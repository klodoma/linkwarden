import { Link } from "@linkwarden/prisma/client";
import { Page } from "playwright";
import { createFile, readFile, removeFile } from "@linkwarden/filesystem";
import { prisma } from "@linkwarden/prisma";
import { getYoutubeId } from "@linkwarden/lib/youtubeId";
import { isXUrl } from "@linkwarden/lib/xPost";
import { isNearlyOneColour, pictureHash } from "@linkwarden/lib/pictureChecks";
import { savePictureFrom } from "./directPreview";
import findWall from "./findWall";

// How many of a site's other links a screenshot is compared with
const COMPARED_LINKS = 30;

type LinkToPreview = Pick<Link, "id" | "collectionId" | "url"> & {
  collection: { ownerId: number };
};

/**
 * Makes a link's preview from its open page: the picture the page names, or
 * else a screenshot. Leaves the link without one where the page shows no
 * content, so its card shows the site's colour and icon.
 *
 * `failed` is whether the site answered with an error, and `uploaded` whether
 * the page shows a copy the user sent rather than what the site answered.
 */
const handleArchivePreview = async (
  link: LinkToPreview,
  page: Page,
  { failed = false, uploaded = false } = {}
) => {
  // Without an account X's pages show a loading screen, and name one picture
  // for all of them. What a post offers was tried before (saveDirectPreview).
  if (isXUrl(link.url)) return;

  const wall = uploaded ? null : await findWall(page, link.url);
  const isOtherPage = wall === "address" || wall === "captcha";

  const picture = await page.evaluate(() => {
    const named = document.querySelector<HTMLMetaElement>(
      'meta[property="og:image"], meta[name="og:image"], meta[name="twitter:image"]'
    )?.content;

    try {
      return named ? new URL(named, document.baseURI).href : null;
    } catch {
      return null;
    }
  });

  // A page behind a cookie notice or a login box still names its own picture
  if (
    !isOtherPage &&
    picture &&
    /^https?:/.test(picture) &&
    (await savePictureFrom(picture, link))
  )
    return;

  // An error page, or a video whose thumbnail couldn't be had: YouTube's own
  // page is a player that hasn't started
  if (wall || (failed && !uploaded) || getYoutubeId(link.url)) {
    console.log(
      `No preview for link ${link.id}: ${wall ?? "nothing worth a screenshot"}`
    );
    return;
  }

  const screenshot = await page.screenshot({ type: "jpeg", quality: 80 });

  if (
    Buffer.byteLength(screenshot) >
    1024 * 1024 * Number(process.env.PREVIEW_MAX_BUFFER || 10)
  )
    return console.log("Error generating preview: Buffer size exceeded");

  if (await isNearlyOneColour(screenshot)) {
    console.log(`No preview for link ${link.id}: the page is blank`);
    return;
  }

  const filePath = `archives/preview/${link.collectionId}/${link.id}.jpeg`;

  await createFile({ data: screenshot, filePath });
  await prisma.link.update({
    where: { id: link.id },
    data: { preview: filePath },
  });

  await dropRepeatedScreenshot(link, screenshot);
};

// Two pages of a site that look exactly the same show something other than
// what's on them, so neither screenshot is kept. Looked for once this one is
// saved, so of two links archived at the same time the later sees the earlier.
async function dropRepeatedScreenshot(link: LinkToPreview, screenshot: Buffer) {
  let host: string;
  try {
    host = new URL(link.url!).host;
  } catch {
    return;
  }

  const others = await prisma.link.findMany({
    where: {
      id: { not: link.id },
      url: { contains: `//${host}`, not: link.url },
      preview: { startsWith: "archives/preview/" },
      collection: { is: { ownerId: link.collection.ownerId } },
    },
    orderBy: { id: "desc" },
    take: COMPARED_LINKS,
    select: { id: true, url: true, preview: true },
  });

  const hash = pictureHash(screenshot);
  const repeated: { id: number; preview: string | null }[] = [];

  for (const other of others) {
    // The search above also finds longer names that start like this one
    if (new URL(other.url!).host !== host) continue;

    const { file } = await readFile(other.preview!);
    if (Buffer.isBuffer(file) && pictureHash(file) === hash)
      repeated.push(other);
  }

  if (repeated.length === 0) return;

  console.log(
    `No preview for link ${link.id}: another page looks exactly the same`
  );

  repeated.push({
    id: link.id,
    preview: `archives/preview/${link.collectionId}/${link.id}.jpeg`,
  });

  for (const { id, preview } of repeated) {
    await prisma.link.updateMany({
      where: { id, preview },
      data: { preview: "unavailable" },
    });
    await removeFile({ filePath: preview! });
  }
}

export default handleArchivePreview;
