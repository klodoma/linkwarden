import { prisma } from "@linkwarden/prisma";
import { CollectionLinkPreview } from "@linkwarden/types/global";

type PreviewRow = Omit<CollectionLinkPreview, "updatedAt"> & {
  updatedAt: Date;
  collectionId: number;
};

const PREVIEWS_PER_COLLECTION = 3;

export default async function getCollection(userId: number) {
  const [user, collectionsWithoutCount] = await Promise.all([
    prisma.user.findUnique({
      where: { id: userId },
      select: { collectionOrder: true },
    }),
    prisma.collection.findMany({
      where: {
        OR: [
          { ownerId: userId },
          { members: { some: { user: { id: userId } } } },
        ],
      },
      include: {
        parent: {
          select: {
            id: true,
            name: true,
          },
        },
        members: {
          include: {
            user: {
              select: {
                username: true,
                name: true,
                image: true,
              },
            },
          },
        },
      },
    }),
  ]);

  const collectionIds = collectionsWithoutCount.map((c) => c.id);

  const [linkCounts, previewRows] =
    collectionIds.length > 0
      ? await Promise.all([
          prisma.link.groupBy({
            by: ["collectionId"],
            where: { collectionId: { in: collectionIds } },
            _count: { _all: true },
          }),
          // The newest links of every collection in one query. Prisma's own
          // "take" inside an include reads all links of each collection first.
          prisma.$queryRaw<PreviewRow[]>`
            SELECT newest.*
            FROM unnest(${collectionIds}::integer[]) AS wanted("id")
            CROSS JOIN LATERAL (
              SELECT "id", "collectionId", "name", "url", "type", "preview",
                     "icon", "iconWeight", "color", "updatedAt"
              FROM "Link"
              WHERE "collectionId" = wanted."id"
              ORDER BY "id" DESC
              LIMIT ${PREVIEWS_PER_COLLECTION}::integer
            ) AS newest
            ORDER BY newest."id" DESC
          `,
        ])
      : [[], []];

  const linkCountByCollectionId = new Map(
    linkCounts.map((row) => [row.collectionId, row._count._all])
  );

  const previewsByCollectionId = new Map<
    number,
    Omit<PreviewRow, "collectionId">[]
  >();
  for (const { collectionId, ...preview } of previewRows) {
    const previews = previewsByCollectionId.get(collectionId);
    if (previews) previews.push(preview);
    else previewsByCollectionId.set(collectionId, [preview]);
  }

  const collections = collectionsWithoutCount.map((collection) => ({
    ...collection,
    previews: previewsByCollectionId.get(collection.id) ?? [],
    _count: { links: linkCountByCollectionId.get(collection.id) ?? 0 },
  }));

  const orderIndex = new Map<number, number>(
    (user?.collectionOrder ?? []).map((id, index) => [Number(id), index])
  );

  collections.sort((a, b) => {
    const aId = Number(a.id);
    const bId = Number(b.id);
    const aIndex = orderIndex.get(aId);
    const bIndex = orderIndex.get(bId);

    if (typeof aIndex === "number" && typeof bIndex === "number") {
      return aIndex - bIndex;
    }

    if (typeof aIndex === "number") return -1;
    if (typeof bIndex === "number") return 1;

    const createdAtDiff = a.createdAt.getTime() - b.createdAt.getTime();
    if (createdAtDiff !== 0) return createdAtDiff;

    return aId - bId;
  });

  return { response: collections, status: 200 };
}
