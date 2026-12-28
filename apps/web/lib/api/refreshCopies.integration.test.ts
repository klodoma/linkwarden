import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { prisma } from "@linkwarden/prisma";
import { removeFile, removeFiles } from "@linkwarden/filesystem";
import verifyUser from "@/lib/api/verifyUser";
import refreshLink from "@/pages/api/v1/links/[id]/archive";
import refreshLinks from "@/pages/api/v1/links/archive";
import refreshCollection from "@/pages/api/v1/collections/[id]/archive";
import refreshAll from "@/pages/api/v1/worker/preservation";

vi.mock("@linkwarden/filesystem", () => ({
  removeFile: vi.fn(),
  removeFiles: vi.fn(),
}));
vi.mock("@/lib/api/verifyUser", () => ({ default: vi.fn() }));

const COPIES = {
  image: "archives/1/1.jpeg",
  pdf: "archives/1/1.pdf",
  readable: "archives/1/1_readability.json",
  monolith: "archives/1/1.html",
  preview: "archives/preview/1/1.jpeg",
};

let userId: number;
let collectionId: number;

beforeAll(async () => {
  await import("dotenv/config");
  if (!process.env.DATABASE_URL)
    throw new Error("DATABASE_URL must be set to run these tests.");

  const suffix = `${Date.now()}_${Math.random().toString(16).slice(2)}`;
  const user = await prisma.user.create({
    data: {
      username: `refresh_test_${suffix}`,
      email: `refresh_test_${suffix}@example.com`,
    },
  });
  userId = user.id;
  // The user for the whole server is the one that may refresh everything
  vi.stubEnv("NEXT_PUBLIC_ADMIN", String(userId));
  vi.mocked(verifyUser).mockResolvedValue(user as any);
  collectionId = (
    await prisma.collection.create({
      data: { name: "Refresh test", ownerId: userId, createdById: userId },
    })
  ).id;
});

afterAll(async () => {
  await prisma.user.delete({ where: { id: userId } });
  await prisma.$disconnect();
  vi.unstubAllEnvs();
});

const createLink = (clientSide = false) =>
  prisma.link.create({
    data: {
      url: "https://example.com/article",
      name: "Article",
      type: "url",
      collectionId,
      createdById: userId,
      collectionOrder: 1,
      lastPreserved: new Date(),
      clientSide,
      ...COPIES,
    },
  });

const call = async (handler: Function, req: object) => {
  const res: any = {};
  res.status = vi.fn(() => res);
  res.json = vi.fn(() => res);
  await handler(req, res);
  expect(res.status).toHaveBeenCalledWith(200);
};

describe.sequential("asking for links to be saved again", () => {
  it.each([
    [
      "one link",
      (id: number) =>
        call(refreshLink, { method: "PUT", query: { id: String(id) } }),
    ],
    [
      "selected links",
      (id: number) =>
        call(refreshLinks, {
          method: "DELETE",
          body: { linkIds: [id] },
        }),
    ],
    [
      "a collection",
      () =>
        call(refreshCollection, {
          method: "PUT",
          query: { id: String(collectionId) },
        }),
    ],
    [
      "all links",
      () =>
        call(refreshAll, {
          method: "DELETE",
          body: { action: "allAndRePreserve" },
        }),
    ],
  ])("keeps the copies there are, for %s", async (_, ask) => {
    const { id } = await createLink();

    await ask(id);

    expect(
      await prisma.link.findUniqueOrThrow({ where: { id } })
    ).toMatchObject({ ...COPIES, refreshing: true, lastPreserved: null });
    expect(removeFile).not.toHaveBeenCalled();
    expect(removeFiles).not.toHaveBeenCalled();
  });

  it("leaves a link with an uploaded file out of a bulk refresh", async () => {
    const { id } = await createLink(true);

    await call(refreshCollection, {
      method: "PUT",
      query: { id: String(collectionId) },
    });

    const link = await prisma.link.findUniqueOrThrow({ where: { id } });
    expect(link.refreshing).toBe(false);
    expect(link.lastPreserved).not.toBeNull();
  });
});
