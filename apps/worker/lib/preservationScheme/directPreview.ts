import { Link } from "@linkwarden/prisma/client";
import type { BrowserContext } from "playwright";
import { generatePreview } from "@linkwarden/lib/generatePreview";
import { safeFetch } from "@linkwarden/lib/safeFetch";
import { getYoutubeId } from "@linkwarden/lib/youtubeId";
import { getXPostId, parseXPost, XPost } from "@linkwarden/lib/xPost";
import { isNearlyOneColour } from "@linkwarden/lib/pictureChecks";

const PICTURE_TIMEOUT_MS = 15_000;
const EMBED_TIMEOUT_MS = 20_000;

type LinkToPreview = Pick<Link, "id" | "collectionId" | "url">;

/**
 * Downloads a picture and saves it as the link's preview. Returns whether it
 * did: a picture that can't be had, or shows nothing, is no reason to fail.
 */
export async function savePictureFrom(url: string, link: LinkToPreview) {
  try {
    const response = await safeFetch(url, { timeout: PICTURE_TIMEOUT_MS });
    if (!response.ok) return false;

    const picture = await response.buffer();
    if (await isNearlyOneColour(picture)) return false;

    return await generatePreview(picture, link.collectionId, link.id);
  } catch (error) {
    console.error("Couldn't download a preview picture:", error);
    return false;
  }
}

async function saveYoutubeThumbnail(id: string, link: LinkToPreview) {
  // Only videos uploaded in HD have the first, every video has the last
  for (const size of ["maxresdefault", "hq720", "hqdefault"]) {
    if (await savePictureFrom(`https://i.ytimg.com/vi/${id}/${size}.jpg`, link))
      return true;
  }

  return false;
}

// Reads a post through the page X offers for showing posts on other sites. The
// post's own page shows nothing but a loading screen without an account.
async function readXPost(
  id: string,
  context: BrowserContext
): Promise<XPost | null> {
  const page = await context.newPage();

  try {
    const [answer] = await Promise.all([
      page.waitForResponse(
        (response) => {
          const { hostname, pathname } = new URL(response.url());
          return (
            hostname === "cdn.syndication.twimg.com" &&
            pathname === "/tweet-result" &&
            response.request().method() === "GET"
          );
        },
        { timeout: EMBED_TIMEOUT_MS }
      ),
      page.goto(
        `https://platform.twitter.com/embed/Tweet.html?dnt=true&id=${id}`,
        { waitUntil: "commit", timeout: EMBED_TIMEOUT_MS }
      ),
    ]);

    return answer.ok() ? parseXPost(await answer.json()) : null;
  } finally {
    await page.close().catch(() => {});
  }
}

async function saveXPostPicture(
  id: string,
  link: LinkToPreview,
  context: BrowserContext
) {
  const post = await readXPost(id, context);

  for (const picture of [post?.picture, post?.avatar]) {
    if (picture && (await savePictureFrom(picture, link))) return true;
  }

  return false;
}

/**
 * Saves the preview of a link whose site offers its picture without opening
 * the page: a YouTube video or a post on X. Returns whether it saved one, and
 * never throws. Posts need a browser context, videos don't.
 */
export default async function saveDirectPreview(
  link: LinkToPreview,
  context: BrowserContext | null
) {
  try {
    const youtubeId = getYoutubeId(link.url);
    if (youtubeId) return await saveYoutubeThumbnail(youtubeId, link);

    const postId = getXPostId(link.url);
    if (postId && context) return await saveXPostPicture(postId, link, context);
  } catch (error) {
    console.error("Couldn't get a preview without the page:", error);
  }

  return false;
}
