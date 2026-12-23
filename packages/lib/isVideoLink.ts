// Pages that are a single video, by site. Matched on the address alone, so a
// channel or a search page on the same site is not one.
const VIDEO_PAGES: [RegExp, RegExp][] = [
  [/^youtu\.be$/, /^\/[^/]+/],
  [/(^|\.)youtube(-nocookie)?\.com$/, /^\/(watch|shorts\/|live\/|embed\/)/],
  [/(^|\.)vimeo\.com$/, /^\/(video\/)?\d+/],
  [/(^|\.)dailymotion\.com$/, /^\/video\//],
  [/(^|\.)twitch\.tv$/, /^\/(videos\/|[^/]+\/clip\/)/],
  [/(^|\.)tiktok\.com$/, /^\/@[^/]+\/video\//],
];

export function isVideoLink(url?: string | null) {
  if (!url) return false;

  try {
    const { hostname, pathname } = new URL(url);
    return VIDEO_PAGES.some(
      ([host, path]) => host.test(hostname) && path.test(pathname)
    );
  } catch {
    return false;
  }
}
