import {
  afterAll,
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";
import { promises as fs } from "node:fs";
import path from "node:path";
import Jimp from "jimp";
import { Browser, chromium } from "playwright";
import { prisma } from "@linkwarden/prisma";
import { safeFetch } from "@linkwarden/lib/safeFetch";
import { jpegSize } from "@linkwarden/lib/pictureChecks";
import archiveHandler from "./archiveHandler";
import { getBrowserOptions } from "./browser";

// Archives links in a real Chromium (skipped where none is installed) and looks
// at the preview each one gets. No request leaves: pages and pictures are the
// made-up ones a test gives, the pages of YouTube and X included.
vi.mock("@linkwarden/lib/ssrf", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@linkwarden/lib/ssrf")>()),
  assertUrlIsSafeForServerSideFetch: vi.fn(),
}));
vi.mock("@linkwarden/lib/safeFetch", () => ({ safeFetch: vi.fn() }));
vi.mock("./fetchHeaders", () => ({
  default: vi.fn(async () => new Headers({ "content-type": "text/html" })),
}));
vi.mock("./preservationScheme/hideAds", () => ({
  getAdBlocker: vi.fn(async () => null),
  hideAds: vi.fn(),
  removeAdElements: vi.fn(async () => 0),
}));

type Answer = string | { status: number; body: string };

let browser: Browser | null = null;
let pages: Record<string, Answer> = {};
let pictures: Record<string, Buffer | Error> = {};
let opened: string[] = [];
const createdUserIds: number[] = [];
const createdCollectionIds: number[] = [];

const storageRoot = () =>
  path.join(process.cwd(), "../..", process.env.STORAGE_FOLDER || "data");
const fileOf = (name: string) => path.join(storageRoot(), name);
const exists = (name: string) =>
  fs.access(fileOf(name)).then(
    () => true,
    () => false
  );

const picture = (width: number, height: number) =>
  new Promise<Buffer>((resolve, reject) => {
    // Two halves, since a picture of one colour is no preview
    const image = new Jimp(width, height, 0x336699ff);
    image.composite(new Jimp(width / 2, height, 0xffcc00ff), 0, 0);
    image.getBufferAsync(Jimp.MIME_JPEG).then(resolve, reject);
  });

beforeAll(async () => {
  await import("dotenv/config");
  if (!process.env.DATABASE_URL) {
    throw new Error("DATABASE_URL must be set to run these tests.");
  }
  for (const key of Object.keys(process.env)) {
    if (key.startsWith("SPACES_")) delete process.env[key];
  }

  browser = await chromium.launch(getBrowserOptions()).catch(() => null);
  if (!browser) return;

  const newContext = browser.newContext.bind(browser);
  vi.spyOn(browser, "newContext").mockImplementation(async (options) => {
    const context = await newContext(options);
    await context.route("**/*", (route) => {
      const url = route.request().url();
      if (route.request().isNavigationRequest()) opened.push(url);

      const answer = pages[url.split("?")[0]];
      if (answer === undefined) return route.abort();
      const { status, body } =
        typeof answer === "string" ? { status: 200, body: answer } : answer;
      return route.fulfill({
        status,
        body,
        contentType: body.startsWith("{") ? "application/json" : "text/html",
        headers: { "access-control-allow-origin": "*" },
      });
    });
    return context;
  });
});

beforeEach((ctx) => {
  if (!browser) return ctx.skip();
  pages = {};
  pictures = {};
  opened = [];
  vi.stubEnv("ALLOW_PRIVATE_NETWORK_ACCESS", "true");
  vi.stubEnv("DISABLE_BROWSER", undefined);
  vi.stubEnv("DISABLE_PRESERVATION", undefined);
  vi.mocked(safeFetch).mockImplementation(async (url) => {
    const found = pictures[url];
    if (found instanceof Error) throw found;
    return {
      ok: Boolean(found),
      buffer: async () => found ?? Buffer.from("Not found"),
    } as Awaited<ReturnType<typeof safeFetch>>;
  });
});

afterEach(() => {
  vi.unstubAllEnvs();
});

afterAll(async () => {
  await browser?.close();
  await prisma.user.deleteMany({ where: { id: { in: createdUserIds } } });
  for (const id of createdCollectionIds) {
    for (const folder of [`archives/${id}`, `archives/preview/${id}`])
      await fs.rm(fileOf(folder), { recursive: true, force: true });
  }
  vi.restoreAllMocks();
});

type Settings = {
  readable?: boolean;
  screenshotAndPdf?: boolean;
  hideCookieBannersAndAds?: boolean;
  archiveVideosAndPosts?: boolean;
};

const createCollection = async (settings: Settings = {}) => {
  const suffix = `${Date.now()}_${Math.random().toString(16).slice(2)}`;
  const user = await prisma.user.create({
    data: {
      username: `previews_test_${suffix}`,
      email: `previews_test_${suffix}@example.com`,
      archiveAsScreenshot: settings.screenshotAndPdf ?? false,
      archiveAsMonolith: false,
      archiveAsPDF: settings.screenshotAndPdf ?? false,
      archiveAsReadable: settings.readable ?? false,
      archiveAsWaybackMachine: false,
      hideCookieBannersAndAds: settings.hideCookieBannersAndAds ?? false,
      archiveVideosAndPosts: settings.archiveVideosAndPosts,
    },
  });
  createdUserIds.push(user.id);

  const collection = await prisma.collection.create({
    data: { name: "Previews", ownerId: user.id, createdById: user.id },
  });
  createdCollectionIds.push(collection.id);
  return collection;
};

type NewLink = Partial<{
  preview: string;
  readable: string;
  image: string;
  monolith: string;
  pdf: string;
  metaDescription: string;
  indexVersion: number;
}>;

const createLink = async (
  url: string,
  collection: { id: number; ownerId: number },
  data: NewLink = {}
) => {
  const { id } = await prisma.link.create({
    data: {
      url,
      name: "Page",
      collectionId: collection.id,
      createdById: collection.ownerId,
      collectionOrder: 1,
      ...data,
    },
  });
  return id;
};

const archive = async (id: number, on: Browser | null = browser) => {
  const link = await prisma.link.findUniqueOrThrow({
    where: { id },
    include: { tags: true, collection: { include: { owner: true } } },
  });
  const error = await archiveHandler(link, on).then(
    () => null,
    (error) => error
  );
  const saved = await prisma.link.findUniqueOrThrow({ where: { id } });
  const size = saved.preview?.startsWith("archives/")
    ? jpegSize(await fs.readFile(fileOf(saved.preview)))
    : null;
  return { ...saved, size, error };
};

const archiveNew = async (url: string, settings?: Settings) =>
  archive(await createLink(url, await createCollection(settings)));

const words = Array.from({ length: 300 }, (_, i) => `word${i}`).join(" ");
const article = (text = "", head = "") =>
  `<html><head><title>Article</title>${head}</head><body><article><h1>Article ${text}</h1><p>${words}</p></article></body></html>`;

const SCREENSHOT = { width: 1280, height: 720 };

const cookieNotice = `<div style="position: fixed; bottom: 0; left: 0; right: 0;
  padding: 24px; background: white">
  <p>We use cookies to improve your experience.</p>
  <button>Accept all</button></div>`;

describe("the preview of a YouTube video", () => {
  const ID = "dQw4w9WgXcQ";

  it.each([
    `https://www.youtube.com/watch?v=${ID}`,
    `https://www.youtube.com/shorts/${ID}`,
    `https://www.youtube.com/live/${ID}`,
    `https://youtu.be/${ID}`,
  ])("is its thumbnail, even if %s doesn't open", async (url) => {
    pictures[`https://i.ytimg.com/vi/${ID}/maxresdefault.jpg`] = await picture(
      1280,
      720
    );

    const link = await archiveNew(url);

    expect(link.error).not.toBeNull();
    expect(link.size).toEqual({ width: 1000, height: 563 });
  });

  it("is the smaller thumbnail of a video without a large one, not enlarged", async () => {
    pictures[`https://i.ytimg.com/vi/${ID}/hqdefault.jpg`] = await picture(
      480,
      360
    );

    const link = await archiveNew(`https://youtu.be/${ID}`);

    expect(link.size).toEqual({ width: 480, height: 360 });
  });

  it("is never a screenshot of YouTube", async () => {
    pages[`https://www.youtube.com/watch`] = article();

    const link = await archiveNew(`https://www.youtube.com/watch?v=${ID}`);

    expect(link.error).toBeNull();
    expect(link.preview).toBe("unavailable");
  });

  it("is made without a browser too", async () => {
    vi.stubEnv("DISABLE_BROWSER", "true");
    pictures[`https://i.ytimg.com/vi/${ID}/hq720.jpg`] = await picture(
      1280,
      720
    );

    const id = await createLink(
      `https://youtu.be/${ID}`,
      await createCollection()
    );
    const link = await archive(id, null);

    expect(link.size).toEqual({ width: 1000, height: 563 });
    expect(link.readable).toBe("unavailable");
  });
});

describe("the preview of a post on X", () => {
  const EMBED = "https://platform.twitter.com/embed/Tweet.html";
  const ANSWER = "https://cdn.syndication.twimg.com/tweet-result";
  const user = {
    name: "Made Up",
    screen_name: "madeup",
    profile_image_url_https:
      "https://pbs.twimg.com/profile_images/1/a_normal.jpg",
  };

  // X's embed, asking for the post it's to show. The post's own page is a
  // loading screen that names X's banner.
  const showPost = (answer: object) => {
    pages[EMBED] = `<script>
      const id = new URLSearchParams(location.search).get("id");
      fetch("${ANSWER}?id=" + id);
    </script>`;
    pages[ANSWER] = JSON.stringify(answer);
    pages["https://x.com/madeup/status/20"] = article(
      "",
      `<meta property="og:image" content="https://abs.twimg.com/banner.png">`
    );
  };

  beforeEach(async () => {
    pictures["https://abs.twimg.com/banner.png"] = await picture(800, 400);
    pictures["https://pbs.twimg.com/profile_images/1/a_400x400.jpg"] =
      await picture(400, 400);
  });

  it("is the post's own picture", async () => {
    showPost({
      __typename: "Tweet",
      text: "Look",
      user,
      mediaDetails: [{ media_url_https: "https://pbs.twimg.com/media/A.jpg" }],
    });
    pictures["https://pbs.twimg.com/media/A.jpg?name=medium"] = await picture(
      900,
      600
    );

    const link = await archiveNew("https://x.com/madeup/status/20");

    expect(link.size).toEqual({ width: 900, height: 600 });
    expect(opened[0]).toContain("id=20");
  });

  // A pixel of the saved preview, in a drawing 1280 wide
  const pixel = async (
    link: { preview: string | null },
    x: number,
    y: number
  ) => {
    const image = await Jimp.read(fileOf(link.preview!));
    const scale = image.getWidth() / 1280;
    return Jimp.intToRGBA(image.getPixelColor(x * scale, y * scale));
  };

  it("is a card with the author and the text for a post without a picture", async () => {
    showPost({ __typename: "Tweet", text: "<b>Hello</b> & goodbye", user });

    const link = await archiveNew("https://x.com/madeup/status/20");

    // Not the size of a screenshot, which the action takes for a bad preview
    expect(link.size?.width).toBe(1000);
    // The author's picture, whose right half is blue, on the dark card
    const author = await pixel(link, 72 + 100, 64 + 68);
    expect(author.b).toBeGreaterThan(author.r + 60);
    expect((await pixel(link, 20, 20)).r).toBeLessThan(40);
  });

  it("is that card without the author's picture when it can't be downloaded", async () => {
    showPost({ __typename: "Tweet", text: "Hello", user });
    pictures["https://pbs.twimg.com/profile_images/1/a_400x400.jpg"] =
      new Error("Timed out");

    const link = await archiveNew("https://x.com/madeup/status/20");

    expect(link.size?.width).toBe(1000);
  });

  it("is that card when the post's own picture can't be downloaded", async () => {
    showPost({
      __typename: "Tweet",
      text: "Look",
      user,
      mediaDetails: [{ media_url_https: "https://pbs.twimg.com/media/A.jpg" }],
    });

    const link = await archiveNew("https://x.com/madeup/status/20");

    expect(link.size?.width).toBe(1000);
  });

  it("is the author's picture for a post with neither text nor picture", async () => {
    showPost({ __typename: "Tweet", text: "", user });

    const link = await archiveNew("https://x.com/madeup/status/20");

    expect(link.size).toEqual({ width: 400, height: 400 });
  });

  it("is left out for a post the embed doesn't show, never a picture of X's page", async () => {
    showPost({ __typename: "TweetTombstone", tombstone: {} });

    const link = await archiveNew("https://x.com/madeup/status/20");

    expect(link.error).toBeNull();
    expect(link.preview).toBe("unavailable");
  });
});

describe("the preview of any other page", () => {
  const URL_ = "https://site.test/article";

  it("is the picture the page names, by an address relative to it", async () => {
    pages[URL_] = article(
      "",
      `<meta property="og:image" content="../media/a.jpg">`
    );
    pictures["https://site.test/media/a.jpg"] = await picture(600, 300);

    const link = await archiveNew(URL_);

    expect(link.size).toEqual({ width: 600, height: 300 });
  });

  it("is a screenshot when that picture can't be downloaded, and the other formats are saved", async () => {
    pages[URL_] = article(
      "",
      `<meta property="og:image" content="https://site.test/a.jpg">`
    );
    pictures["https://site.test/a.jpg"] = new Error("socket hang up");

    const link = await archiveNew(URL_, { readable: true });

    expect(link.error).toBeNull();
    expect(link.size).toEqual(SCREENSHOT);
    expect(link.readable).toMatch(/^archives\//);
  });

  it("is still the picture the page names behind a cookie notice", async () => {
    pages[URL_] =
      article("", `<meta property="og:image" content="/a.jpg">`) + cookieNotice;
    pictures["https://site.test/a.jpg"] = await picture(600, 300);

    expect((await archiveNew(URL_)).size).toEqual({ width: 600, height: 300 });
  });

  it.each([
    ["a cookie notice", article() + cookieNotice],
    [
      "a cookie notice in a shadow tree",
      `${article()}<div id="host" style="position: fixed; inset: 0"></div><script>
        document.getElementById("host").attachShadow({ mode: "open" }).innerHTML =
          "<div><p>This site uses cookies.</p><button>Alle akzeptieren</button></div>";
      </script>`,
    ],
    [
      "a page that is a cookie notice",
      `<body><h1>Before you continue</h1><p>We use cookies and data.</p>
       <button>Reject all</button><button>Accept all</button></body>`,
    ],
    [
      "a captcha",
      `<html><head><title>Just a moment...</title></head><body><h1>site.test</h1>
       <p>Verifying you are human. This may take a few seconds.</p></body></html>`,
    ],
    [
      "a login page",
      `<body><h1>Sign in to continue</h1><form><input name="user">
       <input type="password"><button>Sign in</button></form></body>`,
    ],
    [
      "a loading page",
      `<body style="background: black"><div style="position: fixed; left: 615px;
       top: 335px; width: 40px; height: 40px; background: white"></div></body>`,
    ],
    ["a blank page", `<body></body>`],
    ["an error page", { status: 503, body: article("unavailable") }],
  ])("is left out for %s", async (_, answer) => {
    pages[URL_] = answer;

    const link = await archiveNew(URL_);

    expect(link.error).toBeNull();
    expect(link.preview).toBe("unavailable");
  });

  it.each([
    ["https://consent.site.test/m", "a consent page"],
    ["https://site.test/login?next=article", "a login page"],
  ])("is left out when the link ends up on %s", async (wall) => {
    pages[URL_] = `<script>location.replace("${wall}")</script>`;
    pages[wall.split("?")[0]] = article(
      "",
      `<meta property="og:image" content="https://site.test/logo.jpg">`
    );
    pictures["https://site.test/logo.jpg"] = await picture(600, 300);

    expect((await archiveNew(URL_)).preview).toBe("unavailable");
  });

  it.each([
    [
      "a menu of cookie recipes that stays on top",
      `<header style="position: sticky; top: 0; height: 80px">
       <a href="/cookies">Cookies</a> <a href="/cakes">Cakes</a></header>`,
    ],
    [
      "a small button for the cookie settings",
      `<button style="position: fixed; bottom: 0; left: 0">Cookies: accepted</button>`,
    ],
  ])("is a screenshot for a page with %s", async (_, extra) => {
    pages[URL_] = extra + article();

    expect((await archiveNew(URL_)).size).toEqual(SCREENSHOT);
  });

  it("is left out for two pages of a site that look the same, but not for others", async () => {
    const collection = await createCollection();
    pages["https://site.test/a"] = article("not found");
    pages["https://site.test/b"] = article("not found");
    pages["https://site.test/c"] = article("of its own");
    pages["https://other.test/a"] = article("not found");

    const ids: number[] = [];
    for (const url of Object.keys(pages)) {
      ids.push(await createLink(url, collection));
      await archive(ids[ids.length - 1]);
    }

    const previews = await prisma.link.findMany({
      where: { id: { in: ids } },
      orderBy: { id: "asc" },
      select: { preview: true },
    });
    const saved = (i: number) =>
      `archives/preview/${collection.id}/${ids[i]}.jpeg`;

    expect(previews.map(({ preview }) => preview)).toEqual([
      "unavailable",
      "unavailable",
      saved(2),
      saved(3),
    ]);
    expect(await exists(saved(0))).toBe(false);
    expect(await exists(saved(1))).toBe(false);
  });
});

describe("a link whose preview alone is made again", () => {
  const URL_ = "https://site.test/article";

  // A link archived before, with a file for each format, and a preview that is
  // to be replaced
  const archivedLink = async (url = URL_) => {
    const collection = await createCollection({ readable: true });
    const id = await createLink(url, collection);
    const folder = `archives/${collection.id}`;
    const files = {
      readable: `${folder}/${id}_readability.json`,
      image: `${folder}/${id}.jpeg`,
      monolith: `${folder}/${id}.html`,
      pdf: `${folder}/${id}.pdf`,
    };
    const oldPreview = `archives/preview/${collection.id}/${id}.jpeg`;

    for (const file of [...Object.values(files), oldPreview]) {
      await fs.mkdir(path.dirname(fileOf(file)), { recursive: true });
      await fs.writeFile(fileOf(file), `old ${file}`);
    }
    const kept = { ...files, metaDescription: "Kept", indexVersion: 7 };
    await prisma.link.update({ where: { id }, data: kept });

    const keptAll = async () => {
      expect(
        await prisma.link.findUniqueOrThrow({ where: { id } })
      ).toMatchObject(kept);
      for (const file of Object.values(files))
        expect(await fs.readFile(fileOf(file), "utf8")).toBe(`old ${file}`);
    };

    return { id, oldPreview, keptAll };
  };

  it("gets one of the page as it is now, and keeps everything else", async () => {
    pages[URL_] = article("", `<meta name="description" content="New">`);
    const { id, keptAll } = await archivedLink();

    const link = await archive(id);

    expect(link.size).toEqual(SCREENSHOT);
    expect(link.lastPreserved).not.toBeNull();
    await keptAll();
  });

  it("loses the old one if the page is gone, and keeps everything else", async () => {
    const { id, oldPreview, keptAll } = await archivedLink();

    const link = await archive(id);

    expect(link.preview).toBe("unavailable");
    expect(link.lastPreserved).not.toBeNull();
    // removeFile doesn't wait for the file to go
    await vi.waitFor(async () => expect(await exists(oldPreview)).toBe(false));
    await keptAll();
  });

  it("keeps everything else without a browser", async () => {
    vi.stubEnv("DISABLE_BROWSER", "true");
    const { id, keptAll } = await archivedLink();

    const link = await archive(id, null);

    expect(link.preview).toBe("unavailable");
    await keptAll();
  });
});

describe("the copies of a video's or a post's page", () => {
  const VIDEO = "https://www.youtube.com/watch?v=dQw4w9WgXcQ";
  const POST = "https://x.com/madeup/status/20";
  const ALL = { readable: true, screenshotAndPdf: true };

  const textOf = async (link: { readable: string | null }) =>
    JSON.parse(await fs.readFile(fileOf(link.readable!), "utf-8"));

  beforeEach(async () => {
    pages["https://www.youtube.com/watch"] = article("of the video");
    pages[POST] = "<body></body>";
    pages["https://platform.twitter.com/embed/Tweet.html"] = `<script>
      fetch("https://cdn.syndication.twimg.com/tweet-result");
    </script>`;
    pages["https://cdn.syndication.twimg.com/tweet-result"] = JSON.stringify({
      __typename: "Tweet",
      text: "Tomatoes &lt;3\nand beans",
      user: { name: "Made Up", screen_name: "madeup" },
    });
    pictures["https://i.ytimg.com/vi/dQw4w9WgXcQ/hq720.jpg"] = await picture(
      1280,
      720
    );
  });

  it("aren't saved for a video, but its text and thumbnail are", async () => {
    const link = await archiveNew(VIDEO, ALL);

    expect(link.error).toBeNull();
    expect(link).toMatchObject({
      image: "unavailable",
      pdf: "unavailable",
      monolith: "unavailable",
    });
    expect(link.textContent).toContain("word299");
    expect(link.size?.width).toBe(1000);
  });

  it("aren't saved for a post, but its text and card are, without opening its page", async () => {
    const link = await archiveNew(POST, ALL);

    expect(link.error).toBeNull();
    expect(link).toMatchObject({
      image: "unavailable",
      pdf: "unavailable",
      monolith: "unavailable",
      metaDescription: "Tomatoes <3\nand beans",
      textContent: "Made Up (@madeup) Tomatoes <3 and beans",
    });
    expect((await textOf(link)).content).toBe(
      "<p>Made Up (@madeup)</p><p>Tomatoes &lt;3<br>and beans</p>"
    );
    expect(link.size?.width).toBe(1000);
    expect(opened).not.toContain(POST);
  });

  it("leave out the text of a post too when the user saves no text", async () => {
    const link = await archiveNew(POST, { screenshotAndPdf: true });

    expect(link.readable).toBe("unavailable");
    expect(link.textContent).toBeNull();
  });

  it.each([VIDEO, POST])(
    "are saved for %s once the user turned them on",
    async (url) => {
      const link = await archiveNew(url, {
        ...ALL,
        archiveVideosAndPosts: true,
      });

      expect(link.error).toBeNull();
      expect(link.image).toMatch(/\.jpeg$/);
      expect(link.pdf).toMatch(/\.pdf$/);
      expect(link.readable).toMatch(/_readability\.json$/);
    }
  );

  it("are saved where a tag's rules ask for them", async () => {
    const collection = await createCollection(ALL);
    const id = await createLink(VIDEO, collection);
    await prisma.link.update({
      where: { id },
      data: {
        tags: {
          create: {
            name: "Keep",
            ownerId: collection.ownerId,
            archiveAsPDF: true,
          },
        },
      },
    });

    const link = await archive(id);

    expect(link.pdf).toMatch(/\.pdf$/);
    expect(link.image).toBe("unavailable");
  });

  it("stay where they were saved before", async () => {
    const id = await createLink(VIDEO, await createCollection(ALL), {
      image: "archives/1/old.jpeg",
      pdf: "archives/1/old.pdf",
    });

    const link = await archive(id);

    expect(link).toMatchObject({
      image: "archives/1/old.jpeg",
      pdf: "archives/1/old.pdf",
    });
    expect(link.textContent).toContain("word299");
  });

  it("are still saved for a page of the site that is neither", async () => {
    pages["https://www.youtube.com/@madeup"] = article("of the channel");

    const link = await archiveNew("https://www.youtube.com/@madeup", ALL);

    expect(link.image).toMatch(/\.jpeg$/);
    expect(link.pdf).toMatch(/\.pdf$/);
  });
});

describe("the mark of a removed original", () => {
  const EMBED = "https://platform.twitter.com/embed/Tweet.html";
  const ANSWER = "https://cdn.syndication.twimg.com/tweet-result";
  const VIDEO = "https://www.youtube.com/watch?v=dQw4w9WgXcQ";
  const POST = "https://x.com/madeup/status/20";
  const saved = {
    image: "archives/1/1.jpeg",
    pdf: "archives/1/1.pdf",
    monolith: "archives/1/1.html",
    readable: "archives/1/1_readability.json",
    preview: "archives/preview/1/1.jpeg",
  };

  // What the thumbnails and the embedding of every video answer
  const showVideo = (thumbnail: number, embed: number) =>
    vi.mocked(safeFetch).mockImplementation(async (url) => {
      const status = url.startsWith("https://i.ytimg.com/") ? thumbnail : embed;
      return {
        ok: status === 200,
        status,
        buffer: async () => picture(480, 360),
      } as Awaited<ReturnType<typeof safeFetch>>;
    });

  const showPost = (answer: Answer) => {
    pages[EMBED] = `<script>fetch("${ANSWER}?id=20")</script>`;
    pages[ANSWER] = answer;
  };
  const note = (text: string) =>
    JSON.stringify({
      __typename: "TweetTombstone",
      tombstone: { text: { text } },
    });

  // Everything is saved, so a removed original has copies to lose
  const refresh = async (url: string, on: Browser | null = browser) => {
    const id = await createLink(
      url,
      await createCollection({
        readable: true,
        screenshotAndPdf: true,
        archiveVideosAndPosts: true,
      }),
      saved
    );
    await prisma.link.update({ where: { id }, data: { refreshing: true } });
    const link = await prisma.link.findUniqueOrThrow({
      where: { id },
      include: { tags: true, collection: { include: { owner: true } } },
    });
    await archiveHandler(link, on).catch(() => {});
    return prisma.link.findUniqueOrThrow({ where: { id } });
  };

  it.each([403, 404])(
    "is given to a video without a thumbnail whose embedding answers %i, and its copies stay",
    async (status) => {
      showVideo(404, status);
      pages["https://www.youtube.com/watch"] = article("Video unavailable");

      const link = await refresh(VIDEO);

      expect(link.originalRemovedAt).not.toBeNull();
      expect(link).toMatchObject(saved);
      expect(opened).toEqual([]);
    }
  );

  it.each([
    ["embedding is turned off", 200, 403],
    ["YouTube asks to slow down", 429, 429],
    ["YouTube is down", 503, 503],
    ["only the thumbnail is missing", 404, 200],
    ["it can't be told", 404, 429],
  ])("isn't given to a video where %s", async (_, thumbnail, embed) => {
    showVideo(thumbnail, embed);
    pages["https://www.youtube.com/watch"] = article("Video unavailable");

    const link = await refresh(VIDEO);

    expect(link.originalRemovedAt).toBeNull();
    // Only the page of a video that is there may take a copy's place
    if (thumbnail !== 200) expect(link).toMatchObject(saved);
    else expect(link.image).not.toBe(saved.image);
  });

  it("is given to a video without a browser too", async () => {
    showVideo(404, 404);

    const link = await refresh(VIDEO, null);

    expect(link.originalRemovedAt).not.toBeNull();
    expect(link).toMatchObject(saved);
  });

  it("is given to a post X says was deleted, and its copies stay", async () => {
    showPost(note("This post was deleted by the post author. Learn more"));
    pages[POST] = article("Something went wrong");

    const link = await refresh(POST);

    expect(link.originalRemovedAt).not.toBeNull();
    expect(link).toMatchObject(saved);
    expect(opened).not.toContain(POST);
  });

  it.each<[string, Answer]>([
    [
      "is only for adults",
      note("Age-restricted adult content. You'll need to log in to X."),
    ],
    ["X doesn't find by its id", { status: 404, body: "<title>X / ?</title>" }],
    ["X limits", { status: 429, body: "{}" }],
    ["X gives an empty answer for", "{}"],
  ])("isn't given to a post that %s", async (_, answer) => {
    showPost(answer);
    pages[POST] = article("Something went wrong");

    const link = await refresh(POST);

    expect(link.originalRemovedAt).toBeNull();
    expect(link).toMatchObject(saved);
  });
});
