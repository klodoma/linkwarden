import { create } from "zustand";
import { LinkIncludingShortenedCollectionAndTags } from "@linkwarden/types/global";

type Link = LinkIncludingShortenedCollectionAndTags;

/** The videos of one list on the page, in its order. */
export type VideoList = {
  id: string;
  videos: Link[];
  // The list has pages it hasn't loaded yet
  loadMore?: () => void;
};

type VideoPlayerStore = {
  link: Link | null;
  list: VideoList | null;
  opener: HTMLElement | null;
  open: (link: Link, list: VideoList | null, opener: HTMLElement) => void;
  show: (link: Link) => void;
  // The page's list changed: it loaded more, or a link was edited
  update: (list: VideoList) => void;
  close: () => void;
};

/** The one video that plays over the page, if any. */
const useVideoPlayer = create<VideoPlayerStore>((set) => ({
  link: null,
  list: null,
  opener: null,
  open: (link, list, opener) => set({ link, list, opener }),
  show: (link) => set({ link }),
  update: (list) =>
    set((state) => (state.list?.id === list.id ? { list } : state)),
  close: () => set({ link: null, list: null, opener: null }),
}));

export default useVideoPlayer;
