import { afterAll, beforeAll, expect, it, vi } from "vitest";
import verifyUser from "./verifyUser";

// "Regenerate Broken Links" against a real database (DATABASE_URL).

vi.mock("@/lib/api/verifyUser", () => ({ default: vi.fn() }));

let prisma: typeof import("@linkwarden/prisma").prisma;
let route: typeof import("@/pages/api/v1/worker/preservation").default;
const createdUserIds: number[] = [];

beforeAll(async () => {
  await import("dotenv/config");
  if (!process.env.DATABASE_URL)
    throw new Error("DATABASE_URL must be set to run these tests.");
  prisma = (await import("@linkwarden/prisma")).prisma;
  route = (await import("@/pages/api/v1/worker/preservation")).default;
});

afterAll(async () => {
  await prisma.user.deleteMany({ where: { id: { in: createdUserIds } } });
  vi.unstubAllEnvs();
});

const requeued = async (archiveVideosAndPosts: boolean) => {
  const suffix = `${Date.now()}_${Math.random().toString(16).slice(2)}`;
  const user = await prisma.user.create({
    data: { username: `broken_${suffix}`, archiveVideosAndPosts },
  });
  createdUserIds.push(user.id);
  const collection = await prisma.collection.create({
    data: { name: "Broken", ownerId: user.id, createdById: user.id },
  });

  const urls = [
    "https://youtu.be/dQw4w9WgXcQ",
    "https://x.com/madeup/status/20",
    "https://example.com/article",
  ];

  for (let i = 0; i < urls.length; i++)
    await prisma.link.create({
      data: {
        url: urls[i],
        name: "Page",
        type: "url",
        collectionId: collection.id,
        createdById: user.id,
        collectionOrder: i,
        image: "unavailable",
        pdf: "unavailable",
        monolith: "unavailable",
        readable: "archives/1/1_readability.json",
        preview: "archives/preview/1/1.jpeg",
        lastPreserved: new Date(),
      },
    });

  vi.stubEnv("NEXT_PUBLIC_ADMIN", String(user.id));
  vi.mocked(verifyUser).mockResolvedValue(user as any);
  const res: any = { status: vi.fn(() => res), json: vi.fn(() => res) };
  await route({ method: "DELETE", body: { action: "allBroken" } } as any, res);
  expect(res.status).toHaveBeenCalledWith(200);

  const links = await prisma.link.findMany({
    where: { collectionId: collection.id, lastPreserved: null },
    orderBy: { collectionOrder: "asc" },
  });
  return links.map((link) => link.url);
};

it("leaves out videos and posts, which are saved without copies of their pages", async () => {
  expect(await requeued(false)).toEqual(["https://example.com/article"]);
});

it("takes them too once the user turned their copies on", async () => {
  expect(await requeued(true)).toHaveLength(3);
});
