-- AlterTable
ALTER TABLE "Link" ADD COLUMN     "originalRemovedAt" TIMESTAMP(3);

-- Links could only be marked by hand before, with a tag. Those with the tag
-- "Original removed" get the mark, as of when the tag was made, and are indexed
-- again, since the index holds a link's tags.
UPDATE "Link"
SET "originalRemovedAt" = marked."createdAt", "indexVersion" = NULL
FROM (
    SELECT "_LinkToTag"."A" AS "linkId", MIN("Tag"."createdAt") AS "createdAt"
    FROM "_LinkToTag"
    JOIN "Tag" ON "Tag"."id" = "_LinkToTag"."B"
    WHERE "Tag"."name" = 'Original removed'
    GROUP BY "_LinkToTag"."A"
) AS marked
WHERE "Link"."id" = marked."linkId";

-- The mark takes the tag's place
DELETE FROM "Tag" WHERE "name" = 'Original removed';
