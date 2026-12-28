import {
  createContext,
  ReactNode,
  RefObject,
  useContext,
  useEffect,
  useId,
  useMemo,
  useRef,
} from "react";
import { LinkIncludingShortenedCollectionAndTags } from "@linkwarden/types/global";
import { getEmbeddedVideo } from "@linkwarden/lib/embeddedVideo";
import { useLinks } from "@linkwarden/router/links";
import useLinkSort from "@/hooks/useLinkSort";
import useVideoPlayer, { VideoList } from "@/store/videoPlayer";

// A ref, so that a longer list doesn't draw every card again
const VideoListContext = createContext<RefObject<VideoList | null> | null>(
  null
);

export const useVideoList = () => useContext(VideoListContext);

/** Tells the play signs inside it which videos come before and after theirs. */
export function VideoListProvider({
  links,
  query,
  children,
}: {
  links?: LinkIncludingShortenedCollectionAndTags[];
  query?: {
    hasNextPage?: boolean;
    isFetchingNextPage?: boolean;
    isFetchNextPageError?: boolean;
    fetchNextPage?: () => unknown;
  };
  children: ReactNode;
}) {
  const id = useId();
  const { isFetchingNextPage, fetchNextPage } = query ?? {};
  // Not again after a failure, which would ask without end
  const hasMore = query?.hasNextPage && !query.isFetchNextPageError;

  const list = useMemo<VideoList>(
    () => ({
      id,
      videos: (links ?? []).filter((link) => getEmbeddedVideo(link.url)),
      loadMore: hasMore
        ? () => {
            if (!isFetchingNextPage) fetchNextPage?.();
          }
        : undefined,
    }),
    [id, links, hasMore, isFetchingNextPage, fetchNextPage]
  );

  const ref = useRef<VideoList | null>(null);
  useEffect(() => {
    ref.current = list;
    useVideoPlayer.getState().update(list);
  }, [list]);

  return (
    <VideoListContext.Provider value={ref}>
      {children}
    </VideoListContext.Provider>
  );
}

/** The same for a page that shows one link: the videos of its collection. */
export function CollectionVideos({
  collectionId,
  children,
}: {
  collectionId: number;
  children: ReactNode;
}) {
  // In the order the collection's own page has
  const [sort] = useLinkSort(true);
  const { links, data } = useLinks({ collectionId, sort });

  return (
    <VideoListProvider links={links} query={data}>
      {children}
    </VideoListProvider>
  );
}
