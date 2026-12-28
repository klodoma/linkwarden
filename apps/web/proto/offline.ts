// PROPOSAL: offline copies of a collection. Its made-up data, and what the
// server would answer. Nothing of this exists behind the real app yet.
import type { CollectionIncludingMembersAndLinkCount } from "@linkwarden/types/global";
import type {
  CollectionOffline,
  LinkOffline,
  OfflineEstimate,
  OfflineKind,
  OfflineLink,
} from "@/components/Offline/offline";
import { makeLink, normalWorld, recount, World } from "./world";

export type OfflineOption = "switch" | "menu";

type Choice = { enabled: boolean; includeSubcollections: boolean };

export type OfflineWorld = {
  option: OfflineOption;
  choices: Map<number, Choice>;
  copies: Map<number, LinkOffline>;
  /** Links switched on in the page: saved one by one while it is open. */
  queue: number[];
  /** Per collection, how often its download was asked about. */
  downloads: Map<number, number>;
};

const MB = 1_000_000;
const LIMIT = 20_000 * MB;
const FREE = 52_000 * MB;
// What the account's other collections take
const ELSEWHERE = 3_150 * MB;

const READING = 5;
const POST_ID = 103;

type Spec = {
  id: number;
  name: string;
  url: string | null;
  type?: string;
  preview?: "picture" | "none" | "saving";
  copy: LinkOffline;
};

const failed = (
  kind: OfflineKind,
  reason: LinkOffline["reason"]
): LinkOffline => ({ state: "failed", kind, bytes: 0, reason });
const saved = (kind: OfflineKind, bytes: number): LinkOffline => ({
  state: "saved",
  kind,
  bytes,
});
const waiting: LinkOffline = { state: "waiting", kind: "page", bytes: 0 };

// One link in each state, all in the Reading list
const SPECS: Spec[] = [
  {
    id: 101,
    name: "An evening at the observatory",
    url: "https://night-sky.example/evening",
    preview: "saving",
    copy: waiting,
  },
  {
    id: 102,
    name: "Binding your own notebook",
    url: null,
    type: "pdf",
    preview: "none",
    copy: saved("file", 3.2 * MB),
  },
  {
    id: POST_ID,
    name: "Wren Alder: moved the tomatoes to the south wall",
    url: "https://short-posts.example/wren/103",
    copy: saved("picture", 0.41 * MB),
  },
  {
    id: 104,
    name: "Photos of the spring walk",
    url: "https://photo-circle.example/p/104",
    preview: "none",
    copy: failed("picture", "login"),
  },
  {
    id: 105,
    name: "The 1962 bus timetable",
    url: "https://old-timetables.example/1962",
    preview: "none",
    copy: failed("page", "gone"),
  },
  {
    id: 106,
    name: "A walk through the old harbour",
    url: "https://clips.example/watch/106",
    copy: failed("video", "video"),
  },
  {
    id: 107,
    name: "Folding a paper boat (video added by hand)",
    url: "https://clips.example/watch/107",
    copy: saved("video", 48 * MB),
  },
];

/** The normal scene, with collections that keep offline copies. */
export const offlineWorld = (option: OfflineOption): World => {
  const world = normalWorld();
  const reading = world.collections.find((c) => c.id === READING)!;
  const copies = new Map<number, LinkOffline>();

  for (const { copy, ...spec } of SPECS) {
    world.links.push(makeLink(spec, reading, []));
    copies.set(spec.id, copy);
  }

  // The rest are web pages, a few of them as text only
  for (const link of world.links) {
    const id = link.id as number;
    if (!copies.has(id))
      copies.set(
        id,
        id % 7 === 0
          ? saved("text", 0.04 * MB)
          : saved("page", (1.2 + ((id * 7) % 17) / 10) * MB)
      );
  }

  return {
    ...recount(world),
    offline: {
      option,
      choices: new Map([
        [1, { enabled: true, includeSubcollections: true }],
        [READING, { enabled: true, includeSubcollections: false }],
      ]),
      copies,
      queue: [],
      downloads: new Map(),
    },
  };
};

const OFF: Choice = { enabled: false, includeSubcollections: false };

const below = (world: World, id: number): number[] =>
  world.collections
    .filter((c) => c.parentId === id)
    .flatMap((c) => [c.id as number, ...below(world, c.id as number)]);

/** The collection whose choice covers this one: itself, or one above it. */
const coveredBy = (world: World, offline: OfflineWorld, id: number) => {
  let collection: CollectionIncludingMembersAndLinkCount | undefined =
    world.collections.find((c) => c.id === id);

  for (let own = true; collection; own = false) {
    const choice = offline.choices.get(collection.id as number);
    if (choice?.enabled && (own || choice.includeSubcollections))
      return collection;

    const { parentId }: { parentId?: number | null } = collection;
    collection = world.collections.find((c) => c.id === parentId);
  }
};

const linksIn = (world: World, ids: number[]) =>
  world.links.filter((l) => ids.includes(l.collection.id as number));

const NEW_PAGE = saved("page", 1.9 * MB);

const estimate = (
  world: World,
  { copies }: OfflineWorld,
  ids: number[]
): OfflineEstimate => {
  const kinds = new Map<OfflineKind, { links: number; bytes: number }>();
  const links = linksIn(world, ids);

  for (const link of links) {
    const copy = copies.get(link.id as number) ?? NEW_PAGE;
    const kind = copy.kind;
    const sum = kinds.get(kind) ?? { links: 0, bytes: 0 };
    sum.links++;
    // A video is counted as its title and picture, not as the video
    if (kind !== "video") sum.bytes += copy.bytes || NEW_PAGE.bytes;
    kinds.set(kind, sum);
  }

  const rows = Array.from(kinds).map(([kind, sum]) => ({ kind, ...sum }));
  return {
    links: links.length,
    bytes: rows.reduce((sum, row) => sum + row.bytes, 0),
    kinds: rows,
  };
};

const bytesOf = (links: OfflineLink[]) =>
  links.reduce((sum, link) => sum + (link.offline?.bytes ?? 0), 0);

/** A link as the server sends it: with its copy's state, where it has one. */
export const withOffline = (world: World, link: OfflineLink): OfflineLink => {
  const { offline } = world;
  if (!offline || !coveredBy(world, offline, link.collection.id as number))
    return link;
  return {
    ...link,
    offline: offline.copies.get(link.id as number) ?? waiting,
  };
};

const allCopies = (world: World) =>
  world.links
    .map((link) => withOffline(world, link))
    .filter((link) => link.offline)
    .sort((a, b) => (b.id as number) - (a.id as number));

const spaceOf = (world: World) => ({
  used: ELSEWHERE + bytesOf(allCopies(world)),
  limit: LIMIT,
  free: FREE,
});

export const collectionOffline = (
  world: World,
  id: number
): CollectionOffline => {
  const offline = world.offline!;

  // Each time the page asks, one more of the links just switched on is saved
  const next = offline.queue.shift();
  if (next !== undefined) {
    const kind = offline.copies.get(next)?.kind ?? "page";
    offline.copies.set(next, saved(kind, NEW_PAGE.bytes));
  }

  const choice = offline.choices.get(id) ?? OFF;
  const cover = coveredBy(world, offline, id);
  const links = linksIn(world, [id]).map((l) => withOffline(world, l));
  const linkOnly = links.filter((l) => l.offline?.reason === "video").length;
  const count = (state: LinkOffline["state"]) =>
    links.filter((l) => l.offline?.state === state).length;

  return {
    ...choice,
    through:
      cover && cover.id !== id
        ? { id: cover.id as number, name: cover.name }
        : null,
    subcollections: below(world, id).length,
    saved: count("saved"),
    waiting: count("waiting"),
    failed: count("failed") - linkOnly,
    linkOnly,
    bytes: bytesOf(links),
    estimate: {
      own: estimate(world, offline, [id]),
      all: estimate(world, offline, [id, ...below(world, id)]),
    },
    space: spaceOf(world),
  };
};

export const setCollectionOffline = (
  world: World,
  id: number,
  { enabled, includeSubcollections }: Choice
) => {
  const offline = world.offline!;
  const isNew = enabled && !offline.choices.get(id)?.enabled;
  offline.choices.set(id, { enabled, includeSubcollections });

  if (isNew) {
    const ids = [id, ...(includeSubcollections ? below(world, id) : [])];
    for (const link of linksIn(world, ids)) {
      const linkId = link.id as number;
      const kind = offline.copies.get(linkId)?.kind ?? "page";
      offline.copies.set(linkId, { state: "waiting", kind, bytes: 0 });
      offline.queue.push(linkId);
    }
  }
};

export const retryOffline = (
  world: World,
  id: number,
  file: { kind?: OfflineKind; bytes?: number }
) => {
  const { copies } = world.offline!;
  const kind = file.kind ?? copies.get(id)?.kind ?? "page";

  if (file.kind) {
    copies.set(id, saved(kind, file.bytes ?? 0));
    // The file is a picture whatever the link had before
    const link = world.links.find((l) => l.id === id);
    if (link && kind === "picture") link.image = `archives/${id}.png`;
  } else copies.set(id, { state: "waiting", kind, bytes: 0 });
};

export const offlineCopies = (world: World) => ({
  links: allCopies(world).filter((l) => l.offline?.state === "saved"),
  space: spaceOf(world),
});

/** Ready after a few questions, as a real one is after a while. */
export const offlineDownload = (world: World, id: number) => {
  const { downloads } = world.offline!;
  const asked = (downloads.get(id) ?? 0) + 1;
  downloads.set(id, asked);

  const progress = Math.min(100, asked * 20);
  return {
    state: progress === 100 ? "ready" : "preparing",
    progress,
    bytes: collectionOffline(world, id).bytes,
  };
};

/** What a saved page's text says. */
export const COPY_TEXT = [
  "This is a made-up page, as Linkwarden saved it. It opens from Linkwarden's own copy, so it stays when the original changes or disappears.",
  "A real copy shows the page as it looked on the day it was saved, with its pictures, and without ads or cookie notices.",
];
