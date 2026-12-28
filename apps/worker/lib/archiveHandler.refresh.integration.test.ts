import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { execFileSync } from "node:child_process";
import { promises as fs } from "node:fs";
import http from "node:http";
import { AddressInfo } from "node:net";
import path from "node:path";
import Jimp from "jimp";
import { Browser } from "playwright";
import { prisma } from "@linkwarden/prisma";
import { Prisma } from "@linkwarden/prisma/client";
import archiveHandler from "./archiveHandler";
import { launchBrowser } from "./browser";

// Saves made-up pages from a local server with the archiver's own browser, then
// has each saved again while the server gives another answer. As in
// archiveHandler.browser.integration.test.ts, *.test names lead to 127.0.0.1.
vi.mock("@linkwarden/lib/ssrf", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@linkwarden/lib/ssrf")>();
  const isTestHost = (hostname: string) => /\.test\.?$/i.test(hostname);

  return {
    ...actual,
    resolveHostnameForServerSideFetch: vi.fn(
      async (hostname: string, lookup?: any) =>
        isTestHost(hostname)
          ? [{ address: "127.0.0.1", family: 4 }]
          : actual.resolveHostnameForServerSideFetch(hostname, lookup)
    ),
    assertUrlIsSafeForServerSideFetch: vi.fn(
      async (value: string, options?: any) =>
        isTestHost(new URL(value).hostname)
          ? new URL(value)
          : actual.assertUrlIsSafeForServerSideFetch(value, options)
    ),
    isUrlSafeForServerSideFetch: vi.fn(async (value: string, options?: any) =>
      isTestHost(new URL(value).hostname)
        ? true
        : actual.isUrlSafeForServerSideFetch(value, options)
    ),
  };
});

const hasMonolith = (() => {
  try {
    execFileSync("monolith", ["--version"], { stdio: "ignore" });
    return true;
  } catch {
    return false;
  }
})();

type Answer = (req: http.IncomingMessage, res: http.ServerResponse) => void;

const html =
  (body: string, status = 200): Answer =>
  (_req, res) => {
    res.writeHead(status, { "content-type": "text/html; charset=utf-8" });
    res.end(
      `<html><head><title>Page</title></head><body>${body}</body></html>`
    );
  };
const article = (word: string) =>
  html(`<article><h1>Story</h1><p>${`${word} `.repeat(300)}</p></article>`);
const redirect =
  (location: string): Answer =>
  (_req, res) =>
    res.writeHead(302, { location }).end();
const file =
  (type: string, data: Buffer): Answer =>
  (_req, res) =>
    res.writeHead(200, { "content-type": type }).end(data);

const answers: Record<string, Answer> = {
  "/": article("Homepage"),
  "/login": article("Login"),
};

let server: http.Server;
let origin: string;
let browser: Browser | null = null;
let count = 0;
const createdUserIds: number[] = [];
const createdCollectionIds: number[] = [];

const inStorage = (filePath: string) =>
  path.join(
    process.cwd(),
    "../..",
    process.env.STORAGE_FOLDER || "data",
    filePath
  );

beforeAll(async () => {
  await import("dotenv/config");
  if (!process.env.DATABASE_URL) {
    throw new Error("DATABASE_URL must be set to run these tests.");
  }
  for (const key of Object.keys(process.env)) {
    if (key.startsWith("SPACES_")) delete process.env[key];
  }
  delete process.env.MEILI_HOST;
  for (const key of [
    "ALLOW_PRIVATE_NETWORK_ACCESS",
    "PROXY",
    "PLAYWRIGHT_WS_URL",
    "DISABLE_BROWSER",
    "DISABLE_PRESERVATION",
  ])
    vi.stubEnv(key, undefined);

  server = http.createServer((req, res) => {
    const { pathname } = new URL(req.url ?? "/", "http://x");
    (answers[pathname] ?? html("Not found", 404))(req, res);
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  origin = `http://site.test:${(server.address() as AddressInfo).port}`;

  browser = await launchBrowser().catch(() => null);
});

afterAll(async () => {
  await browser?.close();
  server.closeAllConnections();
  await new Promise<void>((resolve) => server.close(() => resolve()));
  await prisma.user.deleteMany({ where: { id: { in: createdUserIds } } });
  for (const id of createdCollectionIds)
    for (const folder of [`archives/${id}`, `archives/preview/${id}`])
      await fs.rm(inStorage(folder), { recursive: true, force: true });
  vi.unstubAllEnvs();
});

const read = (id: number) =>
  prisma.link.findUniqueOrThrow({
    where: { id },
    include: { tags: true, collection: { include: { owner: true } } },
  });

/** Saves a page that gives `answer`, and returns its address and its link. */
const save = async (answer: Answer) => {
  const pagePath = `/page-${++count}`;
  answers[pagePath] = answer;

  const suffix = `${Date.now()}_${Math.random().toString(16).slice(2)}`;
  const user = await prisma.user.create({
    data: {
      username: `archive_refresh_test_${suffix}`,
      email: `archive_refresh_test_${suffix}@example.com`,
      archiveAsScreenshot: true,
      archiveAsMonolith: hasMonolith,
      archiveAsPDF: true,
      archiveAsReadable: true,
      archiveAsWaybackMachine: false,
      // No ad lists to download
      hideCookieBannersAndAds: false,
    },
  });
  createdUserIds.push(user.id);
  const collection = await prisma.collection.create({
    data: { name: "Refresh test", ownerId: user.id, createdById: user.id },
  });
  createdCollectionIds.push(collection.id);
  const { id } = await prisma.link.create({
    data: {
      url: origin + pagePath,
      name: "Page",
      collectionId: collection.id,
      createdById: user.id,
      collectionOrder: 1,
    },
  });

  await archiveHandler(await read(id), browser);
  return { pagePath, link: await read(id) };
};

/** Saves the link again, as after a refresh in the app. */
const refresh = async (
  id: number,
  {
    withBrowser = true,
    ...data
  }: Prisma.LinkUpdateInput & { withBrowser?: boolean } = {}
) => {
  await prisma.link.update({
    where: { id },
    data: { ...data, refreshing: true, lastPreserved: null },
  });
  // One that couldn't be opened fails, as it does the first time
  await archiveHandler(await read(id), withBrowser ? browser : null).catch(
    () => {}
  );
  return read(id);
};

const FORMATS = ["image", "pdf", "readable", "monolith"] as const;

/** The copies a link has, with what is in their files. */
const copiesOf = async (link: Awaited<ReturnType<typeof read>>) =>
  Object.fromEntries(
    await Promise.all(
      [...FORMATS, "preview" as const].map(async (format) => [
        format,
        link[format]?.startsWith("archives/")
          ? [
              link[format],
              (await fs.readFile(inStorage(link[format]!))).toString("base64"),
            ]
          : link[format],
      ])
    )
  );

const TIMEOUT = 120_000;

describe.sequential("saving a link again", () => {
  it(
    "replaces the copies of a page that is still there",
    async (ctx) => {
      if (!browser) return ctx.skip();
      const { pagePath, link } = await save(article("Before"));
      const before = await copiesOf(link);
      expect(link.image).toMatch(/^archives\//);
      expect(link.pdf).toMatch(/^archives\//);

      answers[pagePath] = article("After");
      const saved = await refresh(link.id);
      const after = await copiesOf(saved);

      expect(saved.textContent).toContain("After");
      expect(after.image).not.toEqual(before.image);
      expect(after.pdf).not.toEqual(before.pdf);
      expect(after.readable).not.toEqual(before.readable);
      expect(saved.refreshing).toBe(false);
      expect(saved.lastPreserved).not.toBeNull();
    },
    TIMEOUT
  );

  it.for<[string, Answer, boolean]>([
    ["is gone (404)", html("<h1>Not found</h1>", 404), true],
    ["is removed (410)", html("<h1>Removed</h1>", 410), true],
    ["asks to slow down (429)", html("<h1>Too many requests</h1>", 429), false],
    ["is forbidden (403)", html("<h1>Access denied</h1>", 403), false],
    ["is down (503)", html("<h1>Not found: try again</h1>", 503), false],
    ["drops the connection", (req) => req.socket.destroy(), false],
    ["doesn't answer in time", () => {}, false],
    ["leads to a login", redirect("/login"), false],
    ["leads to the homepage", redirect("/"), false],
    [
      "shows a captcha",
      html(`<form id="challenge-form">Are you a person?</form>`),
      false,
    ],
    [
      "shows a login",
      html(`<form>Log in <input type="password" style="width: 200px"></form>`),
      false,
    ],
    [
      "shows a cookie notice",
      html(`<p>We use cookies.</p><button>Accept</button>`),
      false,
    ],
  ])(
    "keeps every copy when the page %s, and marks it only if removed",
    { timeout: TIMEOUT },
    async ([, answer, isRemoved], ctx) => {
      if (!browser) return ctx.skip();
      const { pagePath, link } = await save(article("Before"));
      const before = await copiesOf(link);
      expect(link.originalRemovedAt).toBeNull();

      answers[pagePath] = answer;
      const saved = await refresh(link.id);

      expect(await copiesOf(saved)).toEqual(before);
      expect(saved.textContent).toBe(link.textContent);
      expect(saved.refreshing).toBe(false);
      expect(saved.lastPreserved).not.toBeNull();
      expect(saved.originalRemovedAt !== null).toBe(isRemoved);
    }
  );

  it(
    "keeps the mark, and since when, until the page is back",
    async (ctx) => {
      if (!browser) return ctx.skip();
      const { pagePath, link } = await save(html("<h1>Not found</h1>", 404));
      expect(link.originalRemovedAt).not.toBeNull();

      const stillGone = await refresh(link.id);
      expect(stillGone.originalRemovedAt).toEqual(link.originalRemovedAt);

      answers[pagePath] = html("<h1>Try again later</h1>", 503);
      const down = await refresh(link.id);
      expect(down.originalRemovedAt).toEqual(link.originalRemovedAt);

      answers[pagePath] = article("Back");
      const back = await refresh(link.id);
      expect(back.originalRemovedAt).toBeNull();
      expect(back.textContent).toContain("Back");
    },
    TIMEOUT
  );

  // As sites that scripts fill in do, where the server knows no such file
  it(
    "doesn't mark a page that is sent as not found but shows its content",
    async (ctx) => {
      if (!browser) return ctx.skip();
      const { link } = await save((_req, res) => {
        res.writeHead(404, { "content-type": "text/html" });
        res.end(`<h1>Story</h1><p>${"Some words. ".repeat(100)}</p>`);
      });

      expect(link.originalRemovedAt).toBeNull();
    },
    TIMEOUT
  );

  it(
    "keeps every copy when there is no browser to save it with",
    async (ctx) => {
      if (!browser) return ctx.skip();
      const { link } = await save(article("Before"));

      const saved = await refresh(link.id, { withBrowser: false });

      expect(await copiesOf(saved)).toEqual(await copiesOf(link));
      expect(saved.refreshing).toBe(false);
    },
    TIMEOUT
  );

  it(
    "doesn't take an error page for a copy the first time either",
    async (ctx) => {
      if (!browser) return ctx.skip();
      const { link } = await save(html("<h1>Something went wrong</h1>", 500));

      for (const format of FORMATS) expect(link[format]).toBe("unavailable");
    },
    TIMEOUT
  );

  it(
    "keeps a picture whose address gives a page by now",
    async (ctx) => {
      if (!browser) return ctx.skip();
      const picture = await new Jimp(20, 10, "#c80000").getBufferAsync(
        Jimp.MIME_PNG
      );
      const { pagePath, link } = await save(file("image/png", picture));
      expect(link.image).toMatch(/\.png$/);

      answers[pagePath] = article("Sign up to see this picture");
      const saved = await refresh(link.id);

      expect(await copiesOf(saved)).toEqual(await copiesOf(link));
      expect(saved.type).toBe("image");
      expect(saved.originalRemovedAt).toBeNull();

      answers[pagePath] = html("Not found", 404);
      const gone = await refresh(link.id);

      expect(await copiesOf(gone)).toEqual(await copiesOf(link));
      expect(gone.originalRemovedAt).not.toBeNull();
    },
    TIMEOUT
  );

  it(
    "leaves no old file behind when a picture comes back as another type",
    async (ctx) => {
      if (!browser) return ctx.skip();
      const picture = new Jimp(20, 10, "#c80000");
      const { pagePath, link } = await save(
        file("image/png", await picture.getBufferAsync(Jimp.MIME_PNG))
      );

      answers[pagePath] = file(
        "image/jpeg",
        await picture.getBufferAsync(Jimp.MIME_JPEG)
      );
      const saved = await refresh(link.id);

      expect(saved.image).toMatch(/\.jpeg$/);
      await fs.access(inStorage(saved.image!));
      await expect(fs.access(inStorage(link.image!))).rejects.toThrow();
    },
    TIMEOUT
  );

  it(
    "keeps the files of a link the user uploaded one for",
    async (ctx) => {
      if (!browser) return ctx.skip();
      const { pagePath, link } = await save(article("Before"));
      const before = await copiesOf(link);

      answers[pagePath] = article("After");
      const saved = await refresh(link.id, { clientSide: true });
      const after = await copiesOf(saved);

      expect(after.image).toEqual(before.image);
      expect(after.pdf).toEqual(before.pdf);
      expect(after.monolith).toEqual(before.monolith);
      expect(saved.clientSide).toBe(true);
    },
    TIMEOUT
  );
});
