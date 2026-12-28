import React, { SyntheticEvent } from "react";
import { useTranslation } from "next-i18next";
import { LinkIncludingShortenedCollectionAndTags } from "@linkwarden/types/global";
import { getEmbeddedVideo } from "@linkwarden/lib/embeddedVideo";
import unescapeString from "@/lib/client/unescapeString";
import { cn } from "@/lib/utils";
import useVideoPlayer from "@/store/videoPlayer";
import { useVideoList } from "./VideoList";

// The card around it opens the link and can be dragged, by pointer and keyboard
const keep = (e: SyntheticEvent) => e.stopPropagation();

/** The play sign of a link to a video. Nothing for any other link. */
function PlayButton({
  link,
  className,
  inert,
}: {
  link: LinkIncludingShortenedCollectionAndTags;
  className?: string;
  // Shows the sign only, while links are being selected
  inert?: boolean;
}) {
  const { t } = useTranslation();
  const list = useVideoList();
  const open = useVideoPlayer((state) => state.open);

  if (!getEmbeddedVideo(link.url)) return null;

  return (
    <button
      type="button"
      disabled={inert}
      // Else it counts as disabled wherever its card can't be dragged
      aria-disabled={!!inert}
      aria-label={t("play_video", { name: unescapeString(link.name) })}
      title={t("play")}
      data-testid="play-button"
      className={cn(
        "z-10 w-14 h-14 rounded-full flex items-center justify-center shrink-0",
        "bg-black/60 text-white shadow-lg duration-100",
        "hover:bg-black/80 hover:scale-105 disabled:pointer-events-none",
        "outline-none focus-visible:ring-2 focus-visible:ring-primary",
        className
      )}
      onClick={(e) => {
        e.stopPropagation();
        open(link, list?.current ?? null, e.currentTarget);
      }}
      onPointerDown={keep}
      onMouseDown={keep}
      onTouchStart={keep}
      onKeyDown={keep}
    >
      {/* Moved a little, since a triangle's middle is not its box's */}
      <i className="bi-play-fill text-4xl leading-none translate-x-0.5"></i>
    </button>
  );
}

export default React.memo(PlayButton);
