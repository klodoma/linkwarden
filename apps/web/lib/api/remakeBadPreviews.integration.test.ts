import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import Jimp from "jimp";
import { prisma } from "@linkwarden/prisma";
import remakeBadPreviews from "./remakeBadPreviews";

// Against a real database (DATABASE_URL), with the preview files in memory

const { files } = vi.hoisted(() => ({ files: new Map<string, Buffer>() }));

vi.mock("@linkwarden/filesystem", () => ({
  readFile: vi.fn(async (filePath: string) => {
    const file = files.get(filePath);
    return file
      ? { file, contentType: "image/jpeg", status: 200 }
      : { file: "File not found.", contentType: "text/plain", status: 404 };
  }),
}));

const userIds: number[] = [];

// Half one colour, half another, so that each `shade` is another picture
const picture = async (width: number, height: number, shade: number) => {
  const image = new Jimp(width, height, 0xffffffff);
  image.composite(
    new Jimp(width / 2, height, Jimp.rgbaToInt(shade, 80, 120, 255)),
    0,
    0
  );
  return image.getBufferAsync(Jimp.MIME_JPEG);
};
const screenshot = (shade: number) => picture(1280, 720, shade);
const blank = () =>
  new Jimp(1280, 720, 0x000000ff).getBufferAsync(Jimp.MIME_JPEG);

const createCollection = async () => {
  const suffix = `${Date.now()}_${Math.random().toString(16).slice(2)}`;
  const user = await prisma.user.create({
    data: { username: `remake_test_${suffix}` },
  });
  userIds.push(user.id);
  return prisma.collection.create({
    data: { name: "Remake", ownerId: user.id, createdById: user.id },
  });
};

const settled = {
  readable: "unavailable",
  image: "archives/1/1.jpeg",
  monolith: "archives/1/1.html",
  pdf: "archives/1/1.pdf",
  indexVersion: 5,
  lastPreserved: new Date("2026-01-01"),
};

let nextFile = 1;

const createLink = async (
  collection: { id: number; ownerId: number },
  url: string,
  preview: Buffer | string | null,
  data: object = {}
) => {
  let filePath = preview;
  if (Buffer.isBuffer(preview)) {
    filePath = `archives/preview/${collection.id}/${nextFile++}.jpeg`;
    files.set(filePath, preview);
  }
  return prisma.link.create({
    data: {
      url,
      collectionId: collection.id,
      createdById: collection.ownerId,
      collectionOrder: 1,
      ...settled,
      ...data,
      preview: filePath as string | null,
    },
  });
};

beforeAll(async () => {
  await import("dotenv/config");
  if (!process.env.DATABASE_URL) {
    throw new Error("DATABASE_URL must be set to run these tests.");
  }
});

afterAll(async () => {
  await prisma.user.deleteMany({ where: { id: { in: userIds } } });
});

describe("remakeBadPreviews", () => {
  it("queues the bad previews and leaves the rest of every link as it is", async () => {
    const mine = await createCollection();
    const theirs = await createCollection();
    const same = await screenshot(10);
    const banner = await picture(1000, 500, 20);

    const bad = [
      await createLink(
        mine,
        "https://youtu.be/aaaaaaaaaaa",
        await screenshot(1)
      ),
      await createLink(
        mine,
        "https://www.youtube.com/shorts/aaaaaaaaaaa",
        await screenshot(2)
      ),
      await createLink(mine, "https://x.com/a/status/1", await screenshot(3)),
      await createLink(mine, "https://site.test/blank", await blank()),
      await createLink(mine, "https://site.test/a", same),
      await createLink(mine, "https://site.test/b", same),
      await createLink(mine, "https://x.com/a/status/2", banner),
      await createLink(mine, "https://x.com/a/status/3", banner),
      await createLink(mine, "https://site.test/none", "unavailable"),
      await createLink(
        mine,
        "https://site.test/gone",
        "archives/preview/0/0.jpeg"
      ),
    ];
    const good = [
      await createLink(
        mine,
        "https://youtu.be/bbbbbbbbbbb",
        await picture(1000, 563, 30)
      ),
      await createLink(
        mine,
        "https://x.com/a/status/4",
        await picture(1000, 563, 40)
      ),
      await createLink(mine, "https://site.test/good", await screenshot(50)),
      // The same page saved twice
      await createLink(mine, "https://site.test/twice", await screenshot(60)),
      await createLink(mine, "https://site.test/twice", await screenshot(60)),
      // The same picture on two sites, and one that isn't a screenshot
      await createLink(mine, "https://other.test/a", same),
      await createLink(mine, "https://site.test/c", banner),
      await createLink(mine, "https://site.test/d", banner),
      // Still to be archived, so its other formats would be made as well
      await createLink(mine, "https://x.com/a/status/5", await blank(), {
        lastPreserved: null,
      }),
      await createLink(mine, "https://x.com/a/status/6", await blank(), {
        pdf: null,
      }),
      await createLink(theirs, "https://x.com/a/status/7", await blank()),
    ];

    expect(await remakeBadPreviews(mine.ownerId)).toBe(bad.length);

    const now = async (links: { id: number }[]) =>
      prisma.link.findMany({
        where: { id: { in: links.map(({ id }) => id) } },
        orderBy: { id: "asc" },
      });

    expect(await now(good)).toEqual(good);
    expect(await now(bad)).toEqual(
      bad.map((link) => ({
        ...link,
        preview: null,
        lastPreserved: null,
        updatedAt: expect.any(Date),
      }))
    );

    // Nothing is left to find until the worker has been
    expect(await remakeBadPreviews(mine.ownerId)).toBe(0);
    // Making its pictures takes seconds on a busy machine
  }, 30_000);

  it("goes through more links than it reads at a time", async () => {
    const collection = await createCollection();
    await prisma.link.createMany({
      data: Array.from({ length: 205 }, (_, i) => ({
        url: `https://site.test/${i}`,
        collectionId: collection.id,
        createdById: collection.ownerId,
        collectionOrder: i,
        ...settled,
        preview: "unavailable",
      })),
    });

    expect(await remakeBadPreviews(collection.ownerId)).toBe(205);
  });
});
