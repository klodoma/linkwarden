// Posts on X (Twitter), as X's own embed describes them.

const isXHost = (host: string) =>
  /^((www|mobile|m)\.)?(x|twitter)\.com$/.test(host.toLowerCase());

/** Whether an address is on X, a post or not. */
export function isXUrl(url?: string | null) {
  if (!url) return false;

  try {
    return isXHost(new URL(url).hostname);
  } catch {
    return false;
  }
}

/** The id of the post an address on X opens. */
export function getXPostId(url?: string | null): string | null {
  if (!url || !isXUrl(url)) return null;

  return (
    /^\/(?:i\/web|i|[^/]+)\/status(?:es)?\/(\d{1,20})(?:\/|$)/.exec(
      new URL(url).pathname
    )?.[1] ?? null
  );
}

/**
 * Whether a link's preview is that of a post, which says whose it is. The
 * link's icon isn't laid over it then, unless the user chose one.
 */
export const hasXPostPreview = (link: {
  url?: string | null;
  icon?: string | null;
  preview?: string | null;
}) =>
  !link.icon &&
  Boolean(link.preview?.startsWith("archives/")) &&
  getXPostId(link.url) !== null;

export type XPost = {
  name: string;
  handle: string;
  text: string;
  /** The first photo of the post, or the still picture of its video. */
  picture: string | null;
  /** The author's picture. */
  avatar: string | null;
};

// X serves every picture from here, so nothing else in an answer is fetched
const pictureUrl = (value: unknown) =>
  typeof value === "string" && value.startsWith("https://pbs.twimg.com/")
    ? value
    : null;

const asText = (value: unknown) => (typeof value === "string" ? value : "");

/**
 * Whether X's embed says that a post was removed: it was deleted, or its account
 * was suspended, closed or made private. X shows a note in place of others too,
 * as of one only adults may see, so a note it isn't known to use for these says
 * nothing.
 */
export const isRemovedXPost = (answer: any) =>
  answer?.__typename === "TweetTombstone" &&
  /deleted by the (post|tweet) author|from a suspended account|account (that|which) no longer exists|limits who can view|violated the (x|twitter) rules/i.test(
    asText(answer.tombstone?.text?.text)
  );

/**
 * Reads the answer X's embed gets for a post. Null for one it doesn't show: a
 * deleted post, or one of a private or suspended account.
 */
export function parseXPost(answer: any): XPost | null {
  if (answer?.__typename !== "Tweet" || !answer.user) return null;

  const handle = asText(answer.user.screen_name);
  if (!handle) return null;

  // The range starts after the names a reply opens with. It counts characters,
  // not UTF-16 units.
  let text = Array.from(asText(answer.text))
    .slice(Number(answer.display_text_range?.[0]) || 0)
    .join("");

  for (const link of answer.entities?.urls ?? []) {
    if (asText(link?.url) && asText(link?.display_url))
      text = text.split(link.url).join(link.display_url);
  }

  // The address of the post's own picture, which X doesn't show either
  for (const link of answer.entities?.media ?? []) {
    if (asText(link?.url)) text = text.split(link.url).join("");
  }

  text = text
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&amp;/g, "&")
    .trim();

  // The embed asks before it shows a sensitive picture, so it's left out
  const media = answer.possibly_sensitive
    ? null
    : pictureUrl(answer.mediaDetails?.[0]?.media_url_https);

  return {
    name: asText(answer.user.name) || handle,
    handle,
    text,
    picture: media && `${media}?name=medium`,
    avatar:
      pictureUrl(answer.user.profile_image_url_https)?.replace(
        /_normal(\.\w+)$/,
        "_400x400$1"
      ) ?? null,
  };
}
