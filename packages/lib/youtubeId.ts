const VIDEO_ID = /^[\w-]{11}$/;

/**
 * The id of the video a YouTube address opens, in every form YouTube uses:
 * watch pages, shorts, live streams, embeds and youtu.be, on any of its hosts.
 */
export function getYoutubeId(url?: string | null): string | null {
  if (!url) return null;

  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return null;
  }

  const host = parsed.hostname.toLowerCase();
  const [first, second] = parsed.pathname.split("/").filter(Boolean);
  let id: string | null | undefined;

  if (host === "youtu.be" || host === "www.youtu.be") {
    id = first;
  } else if (/(^|\.)youtube(-nocookie)?\.com$/.test(host)) {
    id = ["shorts", "live", "embed", "v", "e"].includes(first)
      ? second
      : first === "watch"
        ? parsed.searchParams.get("v") ?? second
        : null;
  }

  return id && VIDEO_ID.test(id) ? id : null;
}
