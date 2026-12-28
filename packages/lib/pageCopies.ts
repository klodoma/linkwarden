import { getXPostId } from "./xPost";
import { getYoutubeId } from "./youtubeId";

/**
 * Whether a copy of a link's page, as a screenshot or a PDF, shows nothing of
 * what the link is to: a copy can't play a YouTube video, and a post on X shows
 * only an empty page without an account.
 *
 * Such copies are saved only where a tag's rules ask for them or the user
 * turned them on (archiveVideosAndPosts).
 */
export const pageCopyShowsNothing = (url?: string | null) =>
  getYoutubeId(url) !== null || getXPostId(url) !== null;
