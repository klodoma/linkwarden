import { getYoutubeId } from "./youtubeId";

export type EmbeddedVideo = {
  site: "YouTube" | "Vimeo";
  id: string;
  /** Vimeo's key of an unlisted video, the second part of its address. */
  key?: string;
  /** Where the address says to start, in seconds. */
  start: number;
  /** A short, which is higher than wide. */
  upright: boolean;
};

// "90", "90s", "1m30s", "1h2m3s"
const seconds = (time: string | null) => {
  const parts = /^(?:(\d+)h)?(?:(\d+)m)?(?:(\d+)s?)?$/.exec(time ?? "");
  if (!parts) return 0;

  const [hours, minutes, rest] = parts
    .slice(1)
    .map((part) => Number(part ?? 0));
  return hours * 3600 + minutes * 60 + rest;
};

/** The video of an address whose site has a player to show it in another page. */
export function getEmbeddedVideo(url?: string | null): EmbeddedVideo | null {
  if (!url) return null;

  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return null;
  }

  // A script's address can carry any host: javascript://youtube.com/...
  if (!/^https?:$/.test(parsed.protocol)) return null;

  // The time is in the query or, in older addresses, after the "#"
  const { searchParams: query } = parsed;
  const hash = new URLSearchParams(parsed.hash.slice(1));
  const start = seconds(query.get("t") ?? query.get("start") ?? hash.get("t"));

  const id = getYoutubeId(url);
  if (id)
    return {
      site: "YouTube",
      id,
      start,
      upright: parsed.pathname.startsWith("/shorts/"),
    };

  if (!/^(www\.|player\.)?vimeo\.com$/.test(parsed.hostname)) return null;

  const vimeo = /^\/(?:video\/)?(\d+)(?:\/([\da-f]+))?\/?$/.exec(
    parsed.pathname
  );
  if (!vimeo) return null;

  return {
    site: "Vimeo",
    id: vimeo[1],
    key: vimeo[2] ?? query.get("h") ?? undefined,
    start,
    upright: false,
  };
}

/** Where YouTube's player is when it leaves no cookies before it plays. */
export const YOUTUBE_PLAYER = "https://www.youtube-nocookie.com";

/** The address of the site's own player, which starts at once. */
export function getPlayerUrl(video: EmbeddedVideo, origin: string) {
  if (video.site === "Vimeo") {
    const query = new URLSearchParams({ autoplay: "1", dnt: "1" });
    if (video.key) query.set("h", video.key);
    const start = video.start ? `#t=${video.start}s` : "";
    return `https://player.vimeo.com/video/${video.id}?${query}${start}`;
  }

  const query = new URLSearchParams({
    autoplay: "1",
    playsinline: "1",
    // At its end, more from the same channel only
    rel: "0",
    // Lets the page around it ask for a pause and hear about an error
    enablejsapi: "1",
    origin,
  });
  if (video.start) query.set("start", String(video.start));
  return `${YOUTUBE_PLAYER}/embed/${video.id}?${query}`;
}
