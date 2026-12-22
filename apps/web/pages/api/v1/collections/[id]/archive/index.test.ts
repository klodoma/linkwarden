import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import handler from "./index";
import { prisma } from "@linkwarden/prisma";
import { removeFiles } from "@linkwarden/filesystem";
import verifyUser from "@/lib/api/verifyUser";
import getPermission from "@/lib/api/getPermission";

vi.mock("@linkwarden/prisma", () => ({
  prisma: {
    collection: { findMany: vi.fn() },
    link: { findMany: vi.fn(), updateMany: vi.fn() },
  },
}));
vi.mock("@linkwarden/filesystem", () => ({ removeFiles: vi.fn() }));
vi.mock("@/lib/api/verifyUser", () => ({ default: vi.fn() }));
vi.mock("@/lib/api/getPermission", () => ({ default: vi.fn() }));

const put = async () => {
  const res: any = {};
  res.status = vi.fn(() => res);
  res.json = vi.fn(() => res);
  await handler({ method: "PUT", query: { id: "5" } } as any, res);
  return res;
};

const link = (id: number, over = {}) => ({
  id,
  collectionId: 5,
  url: `https://example.com/${id}`,
  clientSide: false,
  ...over,
});

describe("PUT /api/v1/collections/[id]/archive", () => {
  beforeEach(() => {
    vi.mocked(verifyUser).mockResolvedValue({ id: 1 } as any);
    vi.mocked(getPermission).mockResolvedValue({
      ownerId: 1,
      members: [],
    } as any);
    vi.mocked(prisma.collection.findMany).mockResolvedValue([]);
  });

  afterEach(() => {
    vi.resetAllMocks();
  });

  it("refreshes web links and leaves uploads and links without a usable URL", async () => {
    vi.mocked(prisma.link.findMany).mockResolvedValue([
      link(1),
      link(2, { url: null, clientSide: true }), // an uploaded file
      link(3, { clientSide: true }), // a copy uploaded to a web link
      link(4, { url: null }),
      link(5, { url: "not a url" }),
      link(6, { clientSide: null }),
    ] as any);

    const res = await put();

    expect(res.status).toHaveBeenCalledWith(200);
    expect(vi.mocked(removeFiles).mock.calls).toEqual([
      [1, 5],
      [6, 5],
    ]);
    expect(vi.mocked(prisma.link.updateMany).mock.calls[0][0].where).toEqual({
      id: { in: [1, 6] },
    });
  });

  it("deletes nothing when the collection holds only uploads", async () => {
    vi.mocked(prisma.link.findMany).mockResolvedValue([
      link(2, { url: null, clientSide: true }),
    ] as any);

    await put();

    expect(removeFiles).not.toHaveBeenCalled();
    expect(prisma.link.updateMany).not.toHaveBeenCalled();
  });
});
