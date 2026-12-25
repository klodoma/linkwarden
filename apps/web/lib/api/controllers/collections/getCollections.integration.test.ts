import { afterAll, beforeAll, expect, it, vi } from "vitest";

// Runs against a real database (DATABASE_URL), since the previews come from a
// query written by hand.

let prisma: typeof import("@linkwarden/prisma").prisma;
let getCollections: typeof import("./getCollections").default;

const createdUserIds: number[] = [];

const createUser = async (label: string) => {
  const unique = `${Date.now()}${Math.random().toString(36).slice(2, 7)}`;
  const user = await prisma.user.create({
    data: {
      username: `${label}-${unique}`,
      email: `${label}-${unique}@lab.test`,
    },
  });
  createdUserIds.push(user.id);
  return user;
};

const createCollection = async (
  ownerId: number,
  links: string[],
  memberId?: number
) => {
  const { id } = await prisma.collection.create({
    data: {
      name: "collection",
      ownerId,
      createdById: ownerId,
      members: memberId
        ? {
            create: {
              userId: memberId,
              canCreate: false,
              canUpdate: false,
              canDelete: false,
            },
          }
        : undefined,
    },
  });

  // One by one, so the order they were added in is certain
  for (const name of links)
    await prisma.link.create({
      data: {
        name,
        url: "http://localhost/previews",
        collectionId: id,
        createdById: ownerId,
        collectionOrder: 0,
      },
    });

  return id;
};

beforeAll(async () => {
  ({ prisma } = await import("@linkwarden/prisma"));
  getCollections = (await import("./getCollections")).default;
});

afterAll(async () => {
  await prisma.user.deleteMany({ where: { id: { in: createdUserIds } } });
  await prisma.$disconnect();
});

it("gives each collection its own newest three links, in one query", async () => {
  const user = await createUser("previews");
  const other = await createUser("previews-other");

  const full = await createCollection(user.id, ["1", "2", "3", "4", "5"]);
  const single = await createCollection(user.id, ["only"]);
  const empty = await createCollection(user.id, []);
  const shared = await createCollection(other.id, ["shared"], user.id);
  await createCollection(other.id, ["private"]);

  const query = vi.spyOn(prisma, "$queryRaw");
  const { response } = await getCollections(user.id);
  expect(query).toHaveBeenCalledTimes(1);
  query.mockRestore();

  const seen = Object.fromEntries(
    response.map((c) => [c.id, [c._count.links, c.previews.map((p) => p.name)]])
  );
  expect(seen).toEqual({
    [full]: [5, ["5", "4", "3"]],
    [single]: [1, ["only"]],
    [empty]: [0, []],
    [shared]: [1, ["shared"]],
  });
});

it("answers an account without collections", async () => {
  const user = await createUser("previews-none");
  expect((await getCollections(user.id)).response).toEqual([]);
});
