import { afterEach, expect, it, vi } from "vitest";

// Outside of React the hook hands back its options, so its request can be run
// directly
vi.mock("./session", () => ({
  useSession: () => ({ status: "authenticated" }),
}));
vi.mock("@tanstack/react-query", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@tanstack/react-query")>()),
  useQuery: (options: unknown) => options,
}));

import { useCollections } from "./collections";

const load = (status: number, response: unknown) => {
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => ({
      ok: status >= 200 && status < 300,
      status,
      json: async () => ({ response }),
    }))
  );

  return (useCollections() as any).queryFn();
};

afterEach(() => vi.unstubAllGlobals());

it("tells a failed load from an account without collections", async () => {
  await expect(load(200, [])).resolves.toEqual([]);
  await expect(load(200, [{ id: 1 }])).resolves.toEqual([{ id: 1 }]);
  await expect(load(500, "Internal error")).rejects.toThrow();
  await expect(load(401, "You must be logged in.")).rejects.toThrow();
});
