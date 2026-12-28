// Linkwarden's API as the browser sees it, answered from a scene's made-up data
// kept in memory. A write changes that copy only, so a dialog's result shows
// until the page is reloaded.
import { Sort, TagSort } from "@linkwarden/types/global";
import {
  collectionOffline,
  COPY_TEXT,
  offlineCopies,
  offlineDownload,
  retryOffline,
  setCollectionOffline,
  withOffline,
} from "./offline";
import { Scene } from "./scenes";
import {
  makeCollection,
  makeLink,
  makeTag,
  publicUser,
  recount,
} from "./world";

export const NOT_IN_PROTOTYPE = "Not in the prototype";

const PAGE_SIZE = 50;

type Request = {
  method: string;
  path: string;
  query: URLSearchParams;
  body: any;
  id: number;
};
type Answer = { status?: number; body: unknown };
type Route = [method: string, path: RegExp, answer: (r: Request) => Answer];

const ok = (response: unknown): Answer => ({ body: { response } });
const notFound = (): Answer => ({
  status: 404,
  body: { response: "Not found." },
});

const byDate = (a: any, b: any) =>
  a.createdAt.localeCompare(b.createdAt) || a.id - b.id;
const byName = (a: any, b: any) => a.name.localeCompare(b.name);
const byCount = (a: any, b: any) => a._count.links - b._count.links;

const reversed =
  (compare: (a: any, b: any) => number) =>
  (a: any, b: any): number =>
    compare(b, a);

const LINK_ORDER: Record<number, (a: any, b: any) => number> = {
  [Sort.DateNewestFirst]: reversed(byDate),
  [Sort.DateOldestFirst]: byDate,
  [Sort.NameAZ]: byName,
  [Sort.NameZA]: reversed(byName),
  [Sort.Custom]: (a, b) => a.collectionOrder - b.collectionOrder,
  [Sort.BestMatch]: reversed(byDate),
};

const TAG_ORDER: Record<number, (a: any, b: any) => number> = {
  [TagSort.DateNewestFirst]: reversed(byDate),
  [TagSort.DateOldestFirst]: byDate,
  [TagSort.NameAZ]: byName,
  [TagSort.NameZA]: reversed(byName),
  [TagSort.LinkCountHighLow]: reversed(byCount),
  [TagSort.LinkCountLowHigh]: byCount,
};

// The cursor is how many rows were already sent
const page = (rows: any[], query: URLSearchParams) => {
  const start = Number(query.get("cursor")) || 0;
  const end = start + PAGE_SIZE;

  return {
    rows: rows.slice(start, end),
    nextCursor: end < rows.length ? end : null,
  };
};

export const CONFIG = {
  DISABLE_REGISTRATION: null,
  ADMIN: 1,
  RSS_POLLING_INTERVAL_MINUTES: 60,
  EMAIL_PROVIDER: null,
  MAX_FILE_BUFFER: 10,
  USER_CONTENT_DOMAIN: null,
  AI_ENABLED: null,
  INSTANCE_VERSION: process.env.version ?? "v2.18.0",
  STRIPE_ENABLED: null,
  STRIPE_BILLING_PORTAL_URL: null,
  TRIAL_PERIOD_DAYS: null,
  REQUIRE_CC: null,
  DEMO: null,
  DEMO_USERNAME: null,
  DEMO_PASSWORD: null,
  GOOGLE_ENABLED: null,
  POSTHOG_KEY: null,
  POSTHOG_HOST: null,
};

/** Answers `fetch` for one scene. `theme` is the one the page was opened with. */
export function createServer(scene: Scene, theme?: string) {
  const world = scene.world();
  if (theme) world.user.theme = theme;

  let nextId = 10_000;

  const findLink = (id: number) => world.links.find((l) => l.id === id);
  const findCollection = (id?: number) =>
    world.collections.find((c) => c.id === id);

  const tagsFrom = (tags: any[] = []) =>
    tags.map(({ name }) => {
      const known = world.tags.find((t) => t.name === name);
      if (known) return known;

      const tag = makeTag(nextId++, name);
      world.tags.push(tag);
      return tag;
    });

  const collectionFrom = (asked: any) => {
    const known =
      findCollection(asked?.id) ??
      world.collections.find((c) => c.name === (asked?.name ?? "Unorganized"));
    if (known) return known;

    const collection = makeCollection({
      id: nextId++,
      name: asked?.name ?? "Unorganized",
    });
    world.collections.push(collection);
    return collection;
  };

  const linkRows = (query: URLSearchParams) => {
    const collectionId = Number(query.get("collectionId"));
    const tagId = Number(query.get("tagId"));
    const words = (query.get("searchQueryString") ?? "")
      .toLowerCase()
      .split(/\s+/)
      .filter(Boolean);

    return world.links
      .filter(
        (l) =>
          (!collectionId || l.collection.id === collectionId) &&
          (!tagId || l.tags.some((t) => t.id === tagId)) &&
          (query.get("pinnedOnly") !== "true" || l.pinnedBy?.length) &&
          words.every((word) =>
            [l.name, l.url, l.description, ...l.tags.map((t) => t.name)]
              .join(" ")
              .toLowerCase()
              .includes(word)
          )
      )
      .sort(LINK_ORDER[Number(query.get("sort"))] ?? reversed(byDate));
  };

  const removeCollection = (id: number) => {
    world.collections
      .filter((c) => c.parentId === id)
      .forEach((c) => removeCollection(c.id as number));
    world.links = world.links.filter((l) => l.collection.id !== id);
    world.collections = world.collections.filter((c) => c.id !== id);
  };

  const removeTags = (ids: number[]) => {
    world.tags = world.tags.filter((t) => !ids.includes(t.id));
    for (const link of world.links)
      link.tags = link.tags.filter((t) => !ids.includes(t.id));
  };

  const updateUser = (change: any) => {
    Object.assign(world.user, change);
    return ok(world.user);
  };

  const offlineRoutes: Route[] = [
    [
      "GET",
      /^\/api\/v1\/collections\/(\d+)\/offline$/,
      (r) => ok(collectionOffline(world, r.id)),
    ],
    [
      "PUT",
      /^\/api\/v1\/collections\/(\d+)\/offline$/,
      (r) => {
        setCollectionOffline(world, r.id, r.body);
        return ok(collectionOffline(world, r.id));
      },
    ],
    [
      "GET",
      /^\/api\/v1\/collections\/(\d+)\/offline\/download$/,
      (r) => ok(offlineDownload(world, r.id)),
    ],
    [
      "POST",
      /^\/api\/v1\/links\/(\d+)\/offline$/,
      (r) => {
        retryOffline(world, r.id, r.body);
        return ok("Updated.");
      },
    ],
    ["GET", /^\/api\/v1\/offline$/, () => ok(offlineCopies(world))],
  ];

  // Routes that always answer, so every scene shows inside the app
  const account: Route[] = [
    [
      "GET",
      /^\/api\/v1\/auth\/get-session$/,
      () => ({
        body: {
          session: {
            id: "prototype",
            token: "prototype",
            userId: String(world.user.id),
            expiresAt: "2099-01-01T00:00:00.000Z",
            createdAt: world.user.createdAt,
            updatedAt: world.user.createdAt,
          },
          user: {
            id: String(world.user.id),
            name: world.user.name,
            email: world.user.email,
            emailVerified: true,
            createdAt: world.user.createdAt,
            updatedAt: world.user.createdAt,
          },
        },
      }),
    ],
    [
      "GET",
      /^\/api\/v1\/config$/,
      () => ok({ ...CONFIG, OFFLINE_OPTION: world.offline?.option }),
    ],
    ["GET", /^\/api\/v1\/users\/(\d+)$/, () => ok(world.user)],
    ["PUT", /^\/api\/v1\/users\/(\d+)$/, (r) => updateUser(r.body)],
    ["PUT", /^\/api\/v1\/users\/(\d+)\/preference$/, (r) => updateUser(r.body)],
  ];

  const data: Route[] = [
    [
      "GET",
      /^\/api\/v2\/dashboard$/,
      () => {
        const newest = [...world.links].sort(reversed(byDate));
        const pinned = newest.filter((l) => l.pinnedBy?.length);
        const shown = new Set([...newest.slice(0, 16), ...pinned.slice(0, 16)]);

        return {
          body: {
            data: {
              links: newest.filter((l) => shown.has(l)),
              collectionLinks: Object.fromEntries(
                world.user.dashboardSections
                  .filter((s: any) => s.collectionId)
                  .map((s: any) => [
                    s.collectionId,
                    newest
                      .filter((l) => l.collection.id === s.collectionId)
                      .slice(0, 16),
                  ])
              ),
              numberOfPinnedLinks: pinned.length,
              numberOfTags: world.tags.length,
            },
          },
        };
      },
    ],
    [
      "PUT",
      /^\/api\/v2\/dashboard$/,
      (r) => {
        world.user.dashboardSections = r.body
          .filter((s: any) => s.enabled)
          .map((s: any, i: number) => ({
            id: i + 1,
            userId: world.user.id,
            collectionId: null,
            ...s,
          }));
        return ok("Dashboard layout updated.");
      },
    ],

    ["GET", /^\/api\/v1\/collections$/, () => ok(world.collections)],
    [
      "GET",
      /^\/api\/v1\/collections\/(\d+)$/,
      (r) => {
        const collection = findCollection(r.id);
        return collection ? ok(collection) : notFound();
      },
    ],
    [
      "POST",
      /^\/api\/v1\/collections$/,
      (r) => {
        const collection = {
          ...makeCollection({ id: nextId++, name: r.body.name }),
          ...r.body,
          parentId: r.body.parentId ?? null,
        };
        world.collections.push(collection);
        return ok(collection);
      },
    ],
    [
      "PUT",
      /^\/api\/v1\/collections\/(\d+)$/,
      (r) => {
        const collection = findCollection(r.id);
        if (!collection) return notFound();

        const { parentId } = r.body;
        Object.assign(collection, r.body, {
          parentId:
            parentId === "root" ? null : parentId ?? collection.parentId,
        });
        return ok(collection);
      },
    ],
    [
      "DELETE",
      /^\/api\/v1\/collections\/(\d+)$/,
      (r) => {
        const collection = findCollection(r.id);
        if (!collection) return notFound();
        removeCollection(r.id);
        return ok(collection);
      },
    ],

    [
      "GET",
      /^\/api\/v1\/(search|public\/collections\/links)$/,
      (r) => {
        const { rows, nextCursor } = page(linkRows(r.query), r.query);
        const links = rows.map((l) => withOffline(world, l));
        return { body: { data: { links, nextCursor } } };
      },
    ],
    [
      "GET",
      /^\/api\/v1\/links\/(\d+)$/,
      (r) => {
        const link = findLink(r.id);
        return link ? ok(withOffline(world, link)) : notFound();
      },
    ],
    ["GET", /^\/api\/v1\/links\/(\d+)\/highlights$/, () => ok([])],
    // The text of a saved page. Its other copies are loaded by a frame or an
    // image, so those come from the server (apiStub.ts).
    [
      "GET",
      /^\/api\/v1\/archives\/(\d+)$/,
      () => ({
        body: { content: COPY_TEXT.map((p) => `<p>${p}</p>`).join("") },
      }),
    ],

    // PROPOSAL: offline copies (offline.ts)
    ...(world.offline ? offlineRoutes : []),
    [
      "POST",
      /^\/api\/v1\/links$/,
      (r) => {
        const { name, url, description, collection, tags } = r.body;
        const link = makeLink(
          {
            id: nextId++,
            name: name || url || "Untitled",
            url,
            description,
            preview: "none",
          },
          collectionFrom(collection),
          tagsFrom(tags)
        );
        link.createdAt = new Date().toISOString();
        world.links.push(link);
        return ok(link);
      },
    ],
    [
      "PUT",
      /^\/api\/v1\/links\/(\d+)$/,
      (r) => {
        const link = findLink(r.id);
        if (!link) return notFound();

        const collection = collectionFrom(r.body.collection ?? link.collection);
        Object.assign(link, r.body, {
          collection,
          collectionId: collection.id,
          tags: r.body.tags ? tagsFrom(r.body.tags) : link.tags,
        });
        return ok(link);
      },
    ],
    [
      "PUT",
      /^\/api\/v1\/links$/,
      (r) => {
        const { links, newData, removePreviousTags } = r.body;
        for (const { id } of links) {
          const link = findLink(id);
          if (!link) continue;

          const added = tagsFrom(newData.tags);
          const kept = removePreviousTags
            ? []
            : link.tags.filter((t) => !added.includes(t as any));
          link.tags = [...kept, ...added];
          if (newData.collectionId) {
            const collection = collectionFrom({ id: newData.collectionId });
            Object.assign(link, { collection, collectionId: collection.id });
          }
        }
        return ok("Updated.");
      },
    ],
    [
      "DELETE",
      /^\/api\/v1\/links\/(\d+)$/,
      (r) => {
        const link = findLink(r.id);
        if (!link) return notFound();
        world.links = world.links.filter((l) => l !== link);
        return ok(link);
      },
    ],
    [
      "DELETE",
      /^\/api\/v1\/links$/,
      (r) => {
        world.links = world.links.filter(
          (l) => !r.body.linkIds.includes(l.id as number)
        );
        return ok({ count: r.body.linkIds.length });
      },
    ],

    [
      "GET",
      /^\/api\/v1\/tags$/,
      (r) => {
        const search = (r.query.get("search") ?? "").toLowerCase();
        const { rows, nextCursor } = page(
          world.tags
            .filter((t) => t.name.toLowerCase().includes(search))
            .sort(TAG_ORDER[Number(r.query.get("sort"))] ?? reversed(byDate)),
          r.query
        );
        return { body: { data: { tags: rows, nextCursor } } };
      },
    ],
    [
      "GET",
      /^\/api\/v1\/public\/collections\/tags$/,
      () => ({ body: { data: { tags: world.tags } } }),
    ],
    [
      "GET",
      /^\/api\/v1\/tags\/(\d+)$/,
      (r) => {
        const tag = world.tags.find((t) => t.id === r.id);
        return tag ? ok(tag) : notFound();
      },
    ],
    [
      "POST",
      /^\/api\/v1\/tags$/,
      (r) => ok(tagsFrom(r.body.tags.map((t: any) => ({ name: t.label })))),
    ],
    [
      "PUT",
      /^\/api\/v1\/tags\/(\d+)$/,
      (r) => {
        const tag = world.tags.find((t) => t.id === r.id);
        if (!tag) return notFound();
        Object.assign(tag, r.body);
        return ok(tag);
      },
    ],
    [
      "DELETE",
      /^\/api\/v1\/tags\/(\d+)$/,
      (r) => {
        removeTags([r.id]);
        return ok(r.id);
      },
    ],
    [
      "DELETE",
      /^\/api\/v1\/tags$/,
      (r) => {
        const ids = r.body.tagIds ?? [];
        removeTags(ids);
        return ok(ids.length);
      },
    ],

    [
      "PUT",
      /^\/api\/v1\/tags\/merge$/,
      (r) => {
        const [tag] = tagsFrom([{ name: r.body.newTagName }]);
        const merged = r.body.tagIds;
        for (const link of world.links)
          if (link.tags.some((t) => merged.includes(t.id)))
            link.tags = [
              ...link.tags.filter(
                (t) => t.id !== tag.id && !merged.includes(t.id)
              ),
              tag,
            ];
        world.tags = world.tags.filter(
          (t) => t.id === tag.id || !merged.includes(t.id)
        );
        return ok(tag);
      },
    ],

    ["GET", /^\/api\/v1\/users$/, () => ok([world.user])],
    [
      "GET",
      /^\/api\/v1\/public\/users\/(\d+)$/,
      (r) => {
        const user = publicUser(r.id);
        return user ? ok(user) : notFound();
      },
    ],
    [
      "GET",
      /^\/api\/v1\/public\/collections\/(\d+)$/,
      (r) => {
        const collection = findCollection(r.id);
        return collection ? ok(collection) : notFound();
      },
    ],
    ["GET", /^\/api\/v1\/tokens$/, () => ok([])],
    ["GET", /^\/api\/v1\/rss$/, () => ok([])],
    [
      "DELETE",
      /^\/api\/v1\/worker\/preservation$/,
      () => ({ body: { response: "Success.", count: 3 } }),
    ],
    [
      "GET",
      /^\/api\/v1\/worker$/,
      () => ({
        body: {
          data: {
            link: { pending: 0, done: world.links.length, failed: 0 },
            search: { pending: 0, done: world.links.length },
          },
        },
      }),
    ],
  ];

  const json = ({ status = 200, body }: Answer) =>
    new Response(JSON.stringify(body), {
      status,
      headers: { "Content-Type": "application/json" },
    });

  const find = (routes: Route[], method: string, path: string) => {
    for (const [routeMethod, pattern, answer] of routes) {
      const match = routeMethod === method && pattern.exec(path);
      if (match) return { answer, id: Number(match[1]) };
    }
  };

  return {
    world,
    /** Whether a request has a fixture, or is refused. */
    has: (method: string, path: string) =>
      Boolean(find(account, method, path) ?? find(data, method, path)),
    async fetch(url: URL, init: RequestInit = {}): Promise<Response> {
      const method = (init.method ?? "GET").toUpperCase();
      const path = url.pathname;

      const always = find(account, method, path);
      const route = always ?? find(data, method, path);

      if (!route)
        return json({
          status: 501,
          body: { response: `${NOT_IN_PROTOTYPE}: ${method} ${path}` },
        });

      if (!always && scene.data === "never")
        return new Promise(
          (_, reject) =>
            init.signal?.addEventListener("abort", () =>
              reject(new DOMException("Aborted", "AbortError"))
            )
        );

      if (!always && scene.data === "fails")
        return json({
          status: 500,
          body: { response: "The server could not answer (made-up error)." },
        });

      const body =
        typeof init.body === "string" ? JSON.parse(init.body) : undefined;
      const answer = route.answer({
        method,
        path,
        query: url.searchParams,
        body,
        id: route.id,
      });

      if (method !== "GET") recount(world);

      // Serialised at once, so a later write can't change this answer
      return json(answer);
    },
  };
}
