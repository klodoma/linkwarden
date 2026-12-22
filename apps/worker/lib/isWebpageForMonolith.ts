// Their pages are built by scripts around a video or a feed, so a full-page
// copy of one is large and shows nothing useful.
const DYNAMIC_PLATFORMS = [
  "youtube.com",
  "youtu.be",
  "twitter.com",
  "x.com",
  "instagram.com",
  "instagr.am",
  "tiktok.com",
  "vimeo.com",
];

export function isWebpageForMonolith(url: string): boolean {
  try {
    const host = new URL(url).hostname.toLowerCase();

    // The dot matters: "netflix.com" ends in "x.com" too
    return !DYNAMIC_PLATFORMS.some(
      (platform) => host === platform || host.endsWith(`.${platform}`)
    );
  } catch {
    return false;
  }
}
