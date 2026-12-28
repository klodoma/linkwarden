import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { SCENES, sceneById } from "./scenes";
import { createServer } from "./server";
import { getEmbeddedVideo } from "@linkwarden/lib/embeddedVideo";

const ask = async (
  server: ReturnType<typeof createServer>,
  path: string,
  init?: RequestInit
) => {
  const response = await server.fetch(new URL(path, "http://proto"), init);
  return { status: response.status, body: await response.json() };
};

const send = (method: string, body: unknown): RequestInit => ({
  method,
  body: JSON.stringify(body),
});

// Nothing here may reach a network
beforeEach(() => {
  vi.stubGlobal(
    "fetch",
    vi.fn(() => {
      throw new Error("The prototype asked the network.");
    })
  );
});
afterEach(() => {
  expect(fetch).not.toHaveBeenCalled();
  vi.unstubAllGlobals();
});

it.each(SCENES.map((s) => s.id))(
  "signs in and loads the account in the %s scene",
  async (id) => {
    const server = createServer(sceneById(id));
    const session = await ask(server, "/api/v1/auth/get-session");
    const user = await ask(server, `/api/v1/users/${session.body.user.id}`);

    expect(user.body.response.username).toBe("sam");
    expect((await ask(server, "/api/v1/config")).status).toBe(200);
  }
);

it("uses only addresses nobody can register, and public videos", () => {
  const addresses = (id: string) =>
    sceneById(id)
      .world()
      .links.flatMap((link) => link.url ?? []);

  for (const { id } of SCENES) {
    const real = addresses(id).filter(
      (url) => !/\.example$/.test(new URL(url).hostname)
    );

    if (id === "videos" || id === "practice")
      expect(real.every((url) => getEmbeddedVideo(url))).toBe(true);
    else expect(real).toEqual([]);
  }
});

it("has the videos of the videos scene in one collection, beside a page", () => {
  const { links } = sceneById("videos").world();
  const collection = links.filter((l) => l.collection.id === 9);

  expect(collection.length).toBeGreaterThan(5);
  expect(collection.some((l) => !getEmbeddedVideo(l.url))).toBe(true);
});

it("says a read without a fixture is not in the prototype", async () => {
  const server = createServer(sceneById("normal"));

  expect(await ask(server, "/api/v1/something-new")).toEqual({
    status: 501,
    body: { response: "Not in the prototype: GET /api/v1/something-new" },
  });
});

it("filters, searches and pages links", async () => {
  const normal = createServer(sceneById("normal"));
  const recipes = await ask(normal, "/api/v1/search?cursor=0&collectionId=1");
  expect(recipes.body.data.links).toHaveLength(3);

  const soup = await ask(
    normal,
    "/api/v1/search?cursor=0&searchQueryString=tomato"
  );
  expect(soup.body.data.links.map((l: any) => l.id)).toEqual([1]);

  const long = createServer(sceneById("long"));
  const seen = new Set<number>();
  let cursor: number | null = 0;
  while (cursor !== null) {
    const { body }: any = await ask(long, `/api/v1/search?cursor=${cursor}`);
    body.data.links.forEach((l: any) => seen.add(l.id));
    cursor = body.data.nextCursor;
  }
  expect(seen.size).toBe(130);
});

it("has nothing in the empty scene", async () => {
  const server = createServer(sceneById("empty"));

  expect((await ask(server, "/api/v1/collections")).body.response).toEqual([]);
  expect((await ask(server, "/api/v2/dashboard")).body.data.links).toHaveLength(
    0
  );
});

it("fails the data in the error scene", async () => {
  const server = createServer(sceneById("error"));

  expect((await ask(server, "/api/v1/collections")).status).toBe(500);
  expect((await ask(server, "/api/v2/dashboard")).status).toBe(500);
});

it("never answers in the loading scene, until the page gives up", async () => {
  const server = createServer(sceneById("loading"));
  const abort = new AbortController();
  const answer = server.fetch(new URL("http://proto/api/v1/collections"), {
    signal: abort.signal,
  });

  const first = await Promise.race([
    answer.catch(() => "answered"),
    new Promise((resolve) => setTimeout(() => resolve("waiting"), 20)),
  ]);
  expect(first).toBe("waiting");

  abort.abort();
  await expect(answer).rejects.toThrow("Aborted");
});

it("keeps a write for the page, and only there", async () => {
  const server = createServer(sceneById("normal"));

  const { body } = await ask(
    server,
    "/api/v1/links",
    send("POST", {
      url: "https://new.example",
      name: "New",
      collection: { id: 2 },
      tags: [{ name: "books" }, { name: "brand new" }],
    })
  );
  const { id } = body.response;
  const link = await ask(server, `/api/v1/links/${id}`);
  expect(link.body.response.collection.name).toBe("Baking");
  expect(link.body.response.tags.map((t: any) => t.name)).toEqual([
    "books",
    "brand new",
  ]);

  await ask(server, "/api/v1/collections/1", { method: "DELETE" });
  const names = (await ask(server, "/api/v1/collections")).body.response.map(
    (c: any) => c.name
  );
  expect(names).not.toContain("Recipes");
  expect(names).not.toContain("Baking");
  expect((await ask(server, `/api/v1/links/${id}`)).status).toBe(404);

  const other = createServer(sceneById("normal"));
  expect((await ask(other, "/api/v1/collections")).body.response).toHaveLength(
    8
  );
});
