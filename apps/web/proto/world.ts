// The prototype's made-up data. Every site is under .example, which nobody can
// register, so nothing here is, or can become, somebody's real bookmark.
import type {
  CollectionIncludingMembersAndLinkCount,
  CollectionLinkPreview,
  LinkIncludingShortenedCollectionAndTags,
  TagIncludingLinkCount,
} from "@linkwarden/types/global";

export const USER_ID = 1;
const FRIEND_ID = 2;

export type World = {
  user: any;
  collections: CollectionIncludingMembersAndLinkCount[];
  links: LinkIncludingShortenedCollectionAndTags[];
  tags: TagIncludingLinkCount[];
};

const NEWEST = Date.UTC(2026, 10, 30, 9, 30);
const daysAgo = (days: number) =>
  new Date(NEWEST - days * 86_400_000).toISOString();

const people: Record<number, any> = {
  [USER_ID]: { id: USER_ID, name: "Sam Example", username: "sam", image: null },
  [FRIEND_ID]: {
    id: FRIEND_ID,
    name: "Robin Example",
    username: "robin",
    image: null,
  },
};

export const publicUser = (id: number) => people[id];

const section = (
  id: number,
  type: string,
  collectionId: number | null = null
) => ({
  id,
  userId: USER_ID,
  type,
  collectionId,
  order: id - 1,
  createdAt: daysAgo(300),
  updatedAt: daysAgo(300),
});

const makeUser = (collectionOrder: number[], sections: any[]) => ({
  ...people[USER_ID],
  uuid: "00000000-0000-4000-8000-000000000001",
  email: "sam@mail.example",
  emailVerified: daysAgo(300),
  unverifiedNewEmail: null,
  locale: "en",
  parentSubscriptionId: null,
  collectionOrder,
  // Opens a link's details instead of its made-up address
  linksRouteTo: "DETAILS",
  aiTaggingMethod: "DISABLED",
  aiPredefinedTags: [],
  aiTagExistingLinks: false,
  theme: "light",
  dismissedAnnouncementId: null,
  readableFontFamily: "sans-serif",
  readableFontSize: "20px",
  readableLineHeight: "1.8",
  readableLineWidth: "normal",
  preventDuplicateLinks: false,
  archiveAsScreenshot: true,
  archiveAsMonolith: true,
  archiveAsPDF: true,
  archiveAsReadable: true,
  archiveAsWaybackMachine: false,
  hideCookieBannersAndAds: true,
  archiveVideosAndPosts: false,
  referredBy: "rather_not_say",
  acceptPromotionalEmails: false,
  shareUsageAnalytics: false,
  createdAt: daysAgo(300),
  updatedAt: daysAgo(1),
  dashboardSections: sections,
  hasPassword: true,
  hasOAuthAccount: false,
});

type CollectionSpec = {
  id: number;
  name: string;
  parentId?: number;
  description?: string;
  color?: string;
  icon?: string;
  isPublic?: boolean;
  shared?: boolean;
  ownerId?: number;
};

export const makeCollection = (
  spec: CollectionSpec
): CollectionIncludingMembersAndLinkCount => {
  const ownerId = spec.ownerId ?? USER_ID;
  const memberId = ownerId === USER_ID ? FRIEND_ID : USER_ID;

  return {
    id: spec.id,
    name: spec.name,
    description: spec.description ?? "",
    icon: spec.icon ?? null,
    iconWeight: null,
    color: spec.color ?? "#0ea5e9",
    parentId: spec.parentId ?? null,
    isPublic: spec.isPublic ?? false,
    ownerId,
    createdById: ownerId,
    createdAt: daysAgo(200 - spec.id),
    updatedAt: daysAgo(10),
    members:
      spec.shared || ownerId !== USER_ID
        ? [
            {
              collectionId: spec.id,
              userId: memberId,
              canCreate: true,
              canUpdate: false,
              canDelete: false,
              user: people[memberId],
            },
          ]
        : [],
    _count: { links: 0 },
  };
};

export const makeTag = (id: number, name: string): TagIncludingLinkCount =>
  ({
    id,
    name,
    ownerId: USER_ID,
    archiveAsScreenshot: null,
    archiveAsMonolith: null,
    archiveAsPDF: null,
    archiveAsReadable: null,
    archiveAsWaybackMachine: null,
    aiTag: null,
    aiGenerated: false,
    createdAt: daysAgo(150 - (id % 100)),
    updatedAt: daysAgo(20),
    _count: { links: 0 },
  }) as any;

/** The link whose preview is that of a post without a picture (apiStub.ts). */
export const POST_LINK_ID = 900;

type LinkSpec = {
  id: number;
  name: string;
  url?: string | null;
  description?: string;
  type?: string;
  pinned?: boolean;
  // "none": the site gave no picture. "saving": still being preserved.
  preview?: "picture" | "none" | "saving";
  // The original was taken down
  removed?: boolean;
};

export const makeLink = (
  spec: LinkSpec,
  collection: CollectionIncludingMembersAndLinkCount,
  tags: TagIncludingLinkCount[] = []
): LinkIncludingShortenedCollectionAndTags => {
  const saving = spec.preview === "saving";
  const file = (extension: string) =>
    saving ? null : `archives/${collection.id}/${spec.id}.${extension}`;

  return {
    id: spec.id,
    name: spec.name,
    type: spec.type ?? "url",
    description: spec.description ?? "",
    createdById: USER_ID,
    collectionId: collection.id,
    collectionOrder: spec.id,
    icon: null,
    iconWeight: null,
    color: null,
    url: spec.url === undefined ? `https://site-${spec.id}.example` : spec.url,
    textContent: null,
    preview: saving
      ? null
      : spec.preview === "none"
        ? "unavailable"
        : file("jpeg"),
    image: file("png"),
    pdf: file("pdf"),
    readable: spec.id % 3 === 0 ? "unavailable" : file("json"),
    monolith: file("html"),
    clientSide: false,
    aiTagged: false,
    metaDescription: null,
    indexVersion: 1,
    lastPreserved: saving ? null : daysAgo(1),
    refreshing: false,
    originalRemovedAt: spec.removed ? daysAgo(3) : null,
    createdAt: daysAgo(Math.max(0, 60 - spec.id)),
    updatedAt: daysAgo(1),
    tags,
    pinnedBy: spec.pinned ? [{ id: USER_ID }] : [],
    collection,
  } as LinkIncludingShortenedCollectionAndTags;
};

/** What the server sends of a collection's newest links. */
export const previewsOf = (links: LinkIncludingShortenedCollectionAndTags[]) =>
  [...links]
    .sort((a, b) => (b.id as number) - (a.id as number))
    .slice(0, 3)
    .map(
      ({ id, name, url, type, preview, icon, iconWeight, color, updatedAt }) =>
        ({
          id,
          name,
          url,
          type,
          preview,
          icon,
          iconWeight,
          color,
          updatedAt,
        }) as CollectionLinkPreview
    );

/** The counts and previews of collections and tags, taken from the links. */
export const recount = (world: World) => {
  for (const collection of world.collections) {
    const links = world.links.filter((l) => l.collection.id === collection.id);
    collection._count = { links: links.length };
    collection.previews = previewsOf(links);
  }

  for (const tag of world.tags)
    tag._count = {
      links: world.links.filter((l) => l.tags.some((t) => t.id === tag.id))
        .length,
    };

  return world;
};

const COLLECTIONS: CollectionSpec[] = [
  {
    id: 1,
    name: "Recipes",
    description: "Things to cook when there is time",
    color: "#f97316",
    isPublic: true,
  },
  { id: 2, name: "Baking", parentId: 1, color: "#eab308" },
  {
    id: 3,
    name: "Travel",
    description: "Ideas for the summer",
    color: "#22c55e",
    shared: true,
  },
  { id: 4, name: "Trains", parentId: 3, color: "#14b8a6" },
  { id: 5, name: "Reading list", color: "#6366f1" },
  { id: 6, name: "Garden", color: "#84cc16" },
  { id: 7, name: "Home repairs", color: "#ef4444" },
  { id: 8, name: "Film club", color: "#a855f7", ownerId: FRIEND_ID },
];

const TAGS = [
  "article",
  "beginner",
  "books",
  "dinner",
  "map",
  "plants",
  "quick",
  "to read",
  "tools",
  "video",
  "weekend",
];

// Collection, name, site, tags
const LINKS: [number, string, string, number[]][] = [
  [1, "Tomato soup in twenty minutes", "simple-soups.example", [4, 7]],
  [1, "Seven dinners from one pot", "one-pot.example", [4]],
  [1, "How to season a cast-iron pan", "pan-care.example", [2, 9]],
  [2, "Sourdough for beginners", "slow-bread.example", [2, 11]],
  [2, "Lemon cake, step by step", "slow-bread.example", [10, 11]],
  [2, "Why bread needs salt", "kitchen-science.example", [1]],
  [3, "Ten quiet lakes for a long weekend", "quiet-places.example", [5, 11]],
  [3, "What to pack for a week of walking", "trail-notes.example", [2]],
  [3, "Island ferries: summer timetable", "ferries.example", [5]],
  [4, "Night trains, compared", "rail-journal.example", [1, 5]],
  [4, "The slow line along the coast", "rail-journal.example", [10]],
  [5, "A short history of the paperclip", "small-histories.example", [1, 8]],
  [5, "Twelve novels under 200 pages", "book-corner.example", [3, 8]],
  [5, "How maps lie, and why they must", "small-histories.example", [5, 8]],
  [5, "The library that lends tools", "good-ideas.example", [1, 9]],
  [6, "Herbs that survive a north window", "green-sill.example", [6]],
  [6, "When to prune roses", "green-sill.example", [6, 7]],
  [6, "Compost without the smell", "green-sill.example", [2, 6]],
  [7, "Fix a dripping tap", "handy.example", [7, 9]],
  [7, "Which wall plug for which wall", "handy.example", [9]],
  [7, "Painting a door without brush marks", "handy.example", [10]],
  [8, "Five films set in one room", "matinee.example", [10]],
  [8, "Silent films with a live score", "matinee.example", [10, 11]],
  [3, "Cycling along the old canal", "trail-notes.example", [5, 11]],
];

const collectionSections = (collectionId?: number) => [
  section(1, "STATS"),
  section(2, "RECENT_LINKS"),
  section(3, "PINNED_LINKS"),
  ...(collectionId ? [section(4, "COLLECTION", collectionId)] : []),
];

export const normalWorld = (): World => {
  const collections = COLLECTIONS.map(makeCollection);
  const tags = TAGS.map((name, i) => makeTag(i + 1, name));

  const links = LINKS.map(([collectionId, name, site, tagIds], i) =>
    makeLink(
      {
        id: i + 1,
        name,
        url: `https://${site}/${name
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, "-")}`,
        description: i % 2 ? "" : `Saved for later: ${name.toLowerCase()}.`,
        pinned: i % 6 === 0,
        preview: i % 4 === 1 ? "none" : "picture",
        removed: i % 10 === 1 || i % 10 === 2,
      },
      collections[collectionId - 1],
      tagIds.map((id) => tags[id - 1])
    )
  );

  return recount({
    user: makeUser([1, 3, 5, 6, 7, 8], collectionSections(1)),
    collections,
    links,
    tags,
  });
};

export const emptyWorld = (): World => ({
  user: makeUser([], collectionSections()),
  collections: [],
  links: [],
  tags: [],
});

const LONG_NAMES = [
  "Research notes for the community garden's autumn planting schedule",
  "Everything about restoring old wooden window frames",
  "Donaudampfschifffahrtsgesellschaftskapitän",
  "Conference talks to watch again with the whole team, 2019 to 2026",
  "Recipes",
  "Long_file_name_without_any_spaces_that_cannot_wrap_anywhere",
];

/** Long names, 72 collections five levels deep, and more links than one page. */
export const longWorld = (): World => {
  const collections = Array.from({ length: 72 }, (_, i) =>
    makeCollection({
      id: i + 1,
      name: `${LONG_NAMES[i % LONG_NAMES.length]}${i < 6 ? "" : ` (${i + 1})`}`,
      description: i % 5 ? "" : "A description that also runs on. ".repeat(8),
      color: ["#0ea5e9", "#f97316", "#22c55e", "#a855f7"][i % 4],
      // Collections 2 to 5 are each inside the one before
      parentId: i > 0 && i < 5 ? i : undefined,
      shared: i % 7 === 0,
      isPublic: i % 9 === 0,
    })
  );
  const tags = Array.from({ length: 90 }, (_, i) =>
    makeTag(
      i + 1,
      i % 4 ? `tag ${i + 1}` : `a-rather-long-tag-name-number-${i + 1}`
    )
  );

  const links = Array.from({ length: 130 }, (_, i) =>
    makeLink(
      {
        id: i + 1,
        name:
          i % 3 === 0
            ? "An unusually long headline that keeps going well past the point where any card, list row or dialog has room left for it"
            : i % 3 === 1
              ? "Averyveryverylongheadlinewithoutasinglespacesoitcannotwrapanywhereatall"
              : `Short title ${i + 1}`,
        url: `https://a-long-subdomain-name.site-${
          i + 1
        }.example/with/a/path/that/also/goes/on?and=a&query=string`,
        description: i % 2 ? "" : "A long description. ".repeat(20),
        pinned: i % 20 === 0,
        preview: i % 2 ? "none" : "picture",
      },
      collections[i % collections.length],
      tags.slice(i % 60, (i % 60) + (i % 10))
    )
  );

  return recount({
    user: makeUser(
      collections.filter((c) => c.parentId === null).map((c) => c.id as number),
      collectionSections(1)
    ),
    collections,
    links,
    tags,
  });
};

/** The normal scene with 1,234 links and 1,234 tags, for the widest numbers. */
export const bigWorld = (): World => {
  const world = normalWorld();
  const base = world.links;
  const tags = Array.from({ length: 1234 }, (_, i) =>
    i < world.tags.length ? world.tags[i] : makeTag(i + 1, `tag ${i + 1}`)
  );
  const links = Array.from({ length: 1234 }, (_, i) => ({
    ...base[i % base.length],
    id: i + 1,
    name: i < base.length ? base[i].name : `${base[i % base.length].name} ${i}`,
  }));
  return recount({ ...world, tags, links });
};
