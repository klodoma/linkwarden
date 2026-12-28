import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useRouter } from "next/router";
import { useTranslation } from "next-i18next";
import { LinkIncludingShortenedCollectionAndTags } from "@linkwarden/types/global";
import { getEmbeddedVideo, getPlayerUrl } from "@linkwarden/lib/embeddedVideo";
import unescapeString from "@/lib/client/unescapeString";
import useVideoPlayer from "@/store/videoPlayer";
import Practice, { isPart, Part, WHOLE } from "./Practice";
import useYoutubePlayer from "./useYoutubePlayer";
import VideoPlayerView from "./VideoPlayerView";

// How far an arrow key moves, as in YouTube's own player
const ARROW_SECONDS = 5;

// A drawer under the player listens on the document. It would take the focus
// back, close at a click it thinks is outside, and stop the scrolling.
const KEPT_FROM_DRAWERS = ["pointerdown", "focusin", "wheel", "touchmove"];

/** Plays a link's video over the page. In the app once, see _app.tsx. */
export default function VideoPlayer() {
  const link = useVideoPlayer((state) => state.link);
  const close = useVideoPlayer((state) => state.close);
  const router = useRouter();

  useEffect(() => {
    router.events.on("routeChangeStart", close);
    return () => router.events.off("routeChangeStart", close);
  }, [router.events, close]);

  return link ? createPortal(<OpenPlayer link={link} />, document.body) : null;
}

type LinkProps = { link: LinkIncludingShortenedCollectionAndTags };

function OpenPlayer({ link }: LinkProps) {
  const dialog = useRef<HTMLDialogElement>(null);
  const { t } = useTranslation();
  const { list, close, show } = useVideoPlayer();

  const videos = list?.videos ?? [];
  const position = videos.findIndex(({ id }) => id === link.id);
  const previous = position > 0 ? videos[position - 1] : undefined;
  const next = position >= 0 ? videos[position + 1] : undefined;

  // Before the last loaded video, so the next one is there in time
  const loadMore = list?.loadMore;
  const nearEnd = position >= videos.length - 2;
  useEffect(() => {
    if (nearEnd) loadMore?.();
  }, [nearEnd, loadMore]);

  // The browser's own dialog keeps the rest of the page out of reach, and is
  // above every other dialog of the app
  useEffect(() => {
    const element = dialog.current!;
    const { opener } = useVideoPlayer.getState();
    const overflow = document.documentElement.style.overflow;
    const keep = (e: Event) => e.stopPropagation();

    for (const event of KEPT_FROM_DRAWERS)
      element.addEventListener(event, keep);
    document.documentElement.style.overflow = "hidden";
    if (!element.open) element.showModal();
    element.focus();

    return () => {
      for (const event of KEPT_FROM_DRAWERS)
        element.removeEventListener(event, keep);
      document.documentElement.style.overflow = overflow;
      element.close();
      opener?.focus({ preventScroll: true });
    };
  }, []);

  // The buttons are new with each video, and the keyboard stays on the one used
  const moved = useRef<"previous" | "next">(undefined);
  const move = (to: "previous" | "next", video: typeof link) => {
    const used = document.activeElement?.closest(`[data-move="${to}"]`);
    moved.current = used ? to : undefined;
    show(video);
  };
  useEffect(() => {
    if (document.activeElement !== document.body) return;
    const button = dialog.current?.querySelector<HTMLElement>(
      `[data-move="${moved.current}"]:enabled`
    );
    (button ?? dialog.current)?.focus();
  }, [link.id]);

  return (
    <dialog
      ref={dialog}
      tabIndex={-1}
      aria-label={unescapeString(link.name) || t("untitled")}
      className="pointer-events-auto m-0 p-0 w-full h-full max-w-none max-h-none bg-transparent backdrop:bg-black/80 overflow-y-auto overscroll-contain outline-none"
      // The back button of a phone
      onCancel={(e) => {
        e.preventDefault();
        close();
      }}
    >
      <div
        className="min-h-full flex justify-center items-start sm:items-center sm:p-4 [@media(max-height:500px)]:!p-0"
        onClick={(e) => e.target === e.currentTarget && close()}
      >
        <Video
          // A new frame each time, which leaves the browser's history alone
          key={link.id}
          link={link}
          position={position >= 0 ? position : undefined}
          count={videos.length}
          more={!!loadMore}
          onPrevious={previous && (() => move("previous", previous))}
          onNext={next && (() => move("next", next))}
          onClose={close}
        />
      </div>
    </dialog>
  );
}

function Video({
  link,
  position,
  count,
  more,
  onPrevious,
  onNext,
  onClose,
}: LinkProps & {
  position?: number;
  count: number;
  more: boolean;
  onPrevious?: () => void;
  onNext?: () => void;
  onClose: () => void;
}) {
  const router = useRouter();
  const video = useMemo(() => getEmbeddedVideo(link.url)!, [link.url]);
  const isYoutube = video.site === "YouTube";

  const [speed, setSpeed] = useState(1);
  const [part, setPart] = useState<Part>(WHOLE);

  const frame = useRef<HTMLIFrameElement>(null);
  const player = useYoutubePlayer(
    frame,
    isYoutube,
    useCallback(
      (time: number, { seekTo }: { seekTo: (seconds: number) => void }) => {
        if (
          part.on &&
          isPart(part) &&
          (time >= part.to || time < part.from - 1)
        )
          seekTo(part.from);
      },
      [part]
    )
  );

  // Before anything on the page hears them: Escape would close a drawer too.
  // While the video itself has the focus, its site gets the keys instead.
  const onKey = (e: KeyboardEvent) => {
    const stop = () => {
      e.preventDefault();
      e.stopImmediatePropagation();
    };

    if (e.key === "Escape") {
      stop();
      return onClose();
    }

    const target = e.target as HTMLElement;
    if (e.ctrlKey || e.metaKey || e.altKey || target.closest("input")) return;

    if (e.shiftKey && e.code === "KeyN") {
      stop();
      onNext?.();
    } else if (e.shiftKey && e.code === "KeyP") {
      stop();
      onPrevious?.();
    } else if (!isYoutube || player.error !== null) {
      return;
    } else if (e.key === " " && !target.closest("button, a")) {
      stop();
      player.toggle();
    } else if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
      stop();
      player.skip(e.key === "ArrowLeft" ? -ARROW_SECONDS : ARROW_SECONDS);
    }
  };
  const keyListener = useRef(onKey);
  keyListener.current = onKey;
  useEffect(() => {
    const listener = (e: KeyboardEvent) => keyListener.current(e);
    window.addEventListener("keydown", listener, true);
    return () => window.removeEventListener("keydown", listener, true);
  }, []);

  const url = useMemo(
    () => getPlayerUrl(video, window.location.origin),
    [video]
  );

  return (
    <VideoPlayerView
      link={link}
      video={video}
      error={player.error}
      silent={player.silent}
      position={position}
      count={count}
      more={more}
      onPrevious={onPrevious}
      onNext={onNext}
      onClose={onClose}
      onLeave={player.pause}
      isPublicRoute={router.pathname.startsWith("/public")}
      practice={
        isYoutube &&
        player.error === null && (
          <Practice
            time={player.time}
            speed={speed}
            part={part}
            onSpeed={(value) => {
              setSpeed(value);
              player.setSpeed(value);
            }}
            onPart={(value) => {
              setPart(value);
              if (value.on && isPart(value)) player.seekTo(value.from);
            }}
          />
        )
      }
    >
      <iframe
        ref={frame}
        src={url}
        title={unescapeString(link.name) || video.site}
        className="block w-full h-full"
        allow="autoplay; encrypted-media; fullscreen; picture-in-picture"
        allowFullScreen
        // YouTube refuses to play for a page that doesn't say where it is
        referrerPolicy="strict-origin-when-cross-origin"
      />
    </VideoPlayerView>
  );
}
