import { prisma } from "@linkwarden/prisma";
import { Prisma } from "@linkwarden/prisma/client";
import isValidUrl from "@/lib/shared/isValidUrl";

const BATCH_SIZE = 1000;

/**
 * Has the worker save links again. Nothing is deleted here: their copies stay
 * until the worker has a new one to put in place of each (archiveHandler), so a
 * page that is gone keeps what was saved of it.
 *
 * Left out are links without a usable address, and those with a file the user
 * uploaded, which can show more than the server gets to see.
 */
export default async function refreshCopies(where: Prisma.LinkWhereInput) {
  const links = await prisma.link.findMany({
    where: { AND: [where, { url: { not: null }, clientSide: false }] },
    select: { id: true, url: true },
  });

  const ids = links
    .filter(({ url }) => url && isValidUrl(url))
    .map(({ id }) => id);

  for (let i = 0; i < ids.length; i += BATCH_SIZE)
    await prisma.link.updateMany({
      where: { id: { in: ids.slice(i, i + BATCH_SIZE) } },
      data: { refreshing: true, lastPreserved: null },
    });

  return ids.length;
}
