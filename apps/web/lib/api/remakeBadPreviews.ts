import { prisma } from "@linkwarden/prisma";
import { readFile } from "@linkwarden/filesystem";
import {
  isNearlyOneColour,
  isScreenshot,
  pictureHash,
} from "@linkwarden/lib/pictureChecks";
import { getYoutubeId } from "@linkwarden/lib/youtubeId";
import { isXUrl } from "@linkwarden/lib/xPost";

const BATCH_SIZE = 100;

/**
 * Has the worker make the bad previews of a user's links again, and nothing
 * else: the saved copies of the pages stay as they are. Returns how many.
 *
 * Bad are the ones that show something other than what the link is to:
 * - a screenshot of YouTube or X, whose pages show a consent or loading screen
 * - a screenshot that is nearly one colour
 * - the same screenshot, or on X the same picture, as another of the site's
 *   links has
 * - none at all, or a file that is gone
 *
 * A banner the user uploaded is no screenshot, so it's left alone.
 */
export default async function remakeBadPreviews(userId: number) {
  const bad = new Set<number>();
  // The first link with each picture, by its site and the picture
  const seen = new Map<string, { id: number; url: string }>();
  let cursor = 0;

  while (true) {
    const links = await prisma.link.findMany({
      where: {
        id: { gt: cursor },
        collection: { ownerId: userId },
        type: "url",
        url: { not: null },
        preview: { not: null },
        // Archived already, every format of it. The worker takes such a link
        // without a preview as one that needs only that (needsOnlyPreview).
        lastPreserved: { not: null },
        readable: { not: null },
        image: { not: null },
        monolith: { not: null },
        pdf: { not: null },
      },
      orderBy: { id: "asc" },
      take: BATCH_SIZE,
      select: { id: true, url: true, preview: true },
    });

    if (links.length === 0) break;
    cursor = links[links.length - 1].id;

    for (const { id, url, preview } of links) {
      let host: string;
      try {
        host = new URL(url!).host;
      } catch {
        continue;
      }

      if (!preview!.startsWith("archives/")) {
        bad.add(id);
        continue;
      }

      const { file, status } = await readFile(preview!);
      if (!Buffer.isBuffer(file)) {
        // Only one that is gone, not one a remote storage failed to give
        if (status === 404) bad.add(id);
        continue;
      }

      const screenshot = isScreenshot(file);
      if (!screenshot && !isXUrl(url)) continue;

      const picture = `${host} ${pictureHash(file)}`;
      const first = seen.get(picture);
      if (!first) seen.set(picture, { id, url: url! });
      else if (first.url !== url) bad.add(first.id).add(id);

      if (
        screenshot &&
        (isXUrl(url) || getYoutubeId(url) || (await isNearlyOneColour(file)))
      )
        bad.add(id);
    }
  }

  const ids = Array.from(bad);

  for (let i = 0; i < ids.length; i += BATCH_SIZE) {
    await prisma.link.updateMany({
      where: { id: { in: ids.slice(i, i + BATCH_SIZE) } },
      data: { preview: null, lastPreserved: null },
    });
  }

  return ids.length;
}
