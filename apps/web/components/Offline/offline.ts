import {
  ArchivedFormat,
  LinkIncludingShortenedCollectionAndTags,
} from "@linkwarden/types/global";
import { formatAvailable } from "@linkwarden/lib/formatStats";

/** What kind of copy suits a link: a page as page or text, a post as picture,
    a file or a video as itself. */
export type OfflineKind = "page" | "text" | "picture" | "file" | "video";

export type OfflineReason =
  // The site shows only a sign-in page
  | "login"
  // The page no longer exists
  | "gone"
  // The site did not answer
  | "unreachable"
  // The video itself isn't saved, only its title, picture and link
  | "video"
  // The limit for offline copies is reached
  | "space";

/** The state of one link's copy. Only links of an offline collection have it. */
export type LinkOffline = {
  state: "saved" | "waiting" | "failed";
  kind: OfflineKind;
  bytes: number;
  reason?: OfflineReason;
};

export type OfflineEstimate = {
  links: number;
  bytes: number;
  kinds: { kind: OfflineKind; links: number; bytes: number }[];
};

export type OfflineSpace = { used: number; limit: number; free: number };

export type CollectionOffline = {
  enabled: boolean;
  includeSubcollections: boolean;
  /** The collection above whose choice covers this one. */
  through: { id: number; name: string } | null;
  subcollections: number;
  saved: number;
  waiting: number;
  failed: number;
  /** Videos that stay at their site: title, picture and link only. */
  linkOnly: number;
  bytes: number;
  estimate: { own: OfflineEstimate; all: OfflineEstimate };
  space: OfflineSpace;
};

export type OfflineLink = LinkIncludingShortenedCollectionAndTags & {
  offline?: LinkOffline;
};

export const isOffline = (offline?: CollectionOffline | null) =>
  Boolean(offline && (offline.enabled || offline.through));

/** The saved format that a copy opens in, or null for a video. */
export const formatOf = (link: OfflineLink): ArchivedFormat | null => {
  const picture = link.image?.endsWith("png")
    ? ArchivedFormat.png
    : ArchivedFormat.jpeg;

  switch (link.offline?.kind) {
    case "video":
      return null;
    case "text":
      return ArchivedFormat.readability;
    case "picture":
      return picture;
    case "file":
      return link.type === "image" ? picture : ArchivedFormat.pdf;
    default:
      return formatAvailable(link, "monolith")
        ? ArchivedFormat.monolith
        : ArchivedFormat.readability;
  }
};

const UNITS = ["KB", "MB", "GB", "TB"];

/** 1_900_000 as "1.9 MB". */
export const formatBytes = (bytes: number) => {
  let value = bytes / 1000;
  let unit = 0;
  while (value >= 999.5 && unit < UNITS.length - 1) {
    value /= 1000;
    unit++;
  }
  const digits = unit > 0 && value < 10 ? 1 : 0;
  return `${value.toFixed(digits).replace(/\.0$/, "")} ${UNITS[unit]}`;
};
