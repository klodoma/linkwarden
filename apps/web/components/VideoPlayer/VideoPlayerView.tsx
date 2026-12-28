import { ReactNode } from "react";
import Link from "next/link";
import { useTranslation } from "next-i18next";
import { LinkIncludingShortenedCollectionAndTags } from "@linkwarden/types/global";
import { EmbeddedVideo } from "@linkwarden/lib/embeddedVideo";
import { Button } from "@/components/ui/button";
import unescapeString from "@/lib/client/unescapeString";
import { cn } from "@/lib/utils";

// YouTube's numbers (developers.google.com/youtube/iframe_api_reference#onError)
const problemOf = (error: number) =>
  error === 100
    ? "video_is_gone"
    : error === 101 || error === 150
      ? "video_only_on_its_site"
      : "video_does_not_play";

type Props = {
  link: LinkIncludingShortenedCollectionAndTags;
  video: EmbeddedVideo;
  /** The site's player. An error takes its place. */
  children: ReactNode;
  error?: number | null;
  /** The player hasn't answered, so it may be blocked. */
  silent?: boolean;
  /** 0 for the first. Left out for a video that is in no list. */
  position?: number;
  count?: number;
  /** The list goes on after what it has loaded. */
  more?: boolean;
  onPrevious?: () => void;
  onNext?: () => void;
  onClose: () => void;
  onLeave?: () => void;
  isPublicRoute?: boolean;
  practice?: ReactNode;
};

/** What is around a video: moving through the list, and the link's details. */
export default function VideoPlayerView({
  link,
  video,
  children,
  error,
  silent,
  position,
  count = 0,
  more,
  onPrevious,
  onNext,
  onClose,
  onLeave,
  isPublicRoute,
  practice,
}: Props) {
  const { t } = useTranslation();
  const { site, upright } = video;

  const openThere = (
    <a
      href={link.url as string}
      target="_blank"
      rel="noreferrer"
      onClick={onLeave}
    >
      <i className="bi-box-arrow-up-right"></i>
      {t("open_on_site", { site })}
    </a>
  );

  return (
    <div
      className={cn(
        "bg-base-100 text-base-content w-full sm:rounded-xl overflow-hidden",
        // What the window needs besides the video, so that both fit in it
        "[--rest:13rem] [@media(max-height:500px)]:[--rest:3.5rem]",
        !upright && "sm:max-w-[max(24rem,calc((100dvh_-_var(--rest))*16/9))]",
        upright && "sm:max-w-xl"
      )}
      data-testid="video-player"
    >
      <div className="flex items-center gap-1 h-14 px-2">
        {position !== undefined && (count > 1 || more) && (
          <>
            <Button
              variant="ghost"
              className="w-11 h-11 p-0"
              disabled={!onPrevious}
              onClick={onPrevious}
              data-move="previous"
              title={t("previous_video")}
              aria-label={t("previous_video")}
            >
              <i className="bi-skip-start-fill text-2xl"></i>
            </Button>
            <Button
              variant="ghost"
              className="w-11 h-11 p-0"
              disabled={!onNext}
              onClick={onNext}
              data-move="next"
              title={t("next_video")}
              aria-label={t("next_video")}
            >
              <i className="bi-skip-end-fill text-2xl"></i>
            </Button>
            <p className="text-sm text-neutral tabular-nums whitespace-nowrap ml-1">
              {t("video_position", {
                position: position + 1,
                total: more ? `${count}+` : count,
              })}
            </p>
          </>
        )}
        <Button asChild variant="ghost" className="h-11 ml-auto">
          {openThere}
        </Button>
        <Button
          variant="ghost"
          className="w-11 h-11 p-0"
          onClick={onClose}
          title={t("close")}
          aria-label={t("close")}
        >
          <i className="bi-x-lg text-xl"></i>
        </Button>
      </div>

      <div className="bg-black">
        <div
          className={cn(
            "mx-auto",
            upright
              ? "aspect-[9/16] max-w-full h-[calc(100dvh_-_var(--rest))]"
              : "aspect-video max-w-full max-h-[calc(100dvh_-_var(--rest))]"
          )}
        >
          {error == null ? (
            children
          ) : (
            <div
              role="alert"
              className="w-full h-full overflow-y-auto flex flex-col items-center justify-center gap-4 p-5 text-center text-white"
            >
              <i className="bi-camera-video-off text-4xl leading-none text-white/70"></i>
              <p className="max-w-md">{t(problemOf(error), { site })}</p>
              <Button asChild variant="primary">
                {openThere}
              </Button>
            </div>
          )}
        </div>
      </div>

      <div className="p-4 flex flex-col gap-3">
        {silent && error == null && (
          <p role="status" className="text-sm text-neutral">
            <i className="bi-info-circle mr-2"></i>
            {t("video_is_silent", { site })}
          </p>
        )}

        {practice}

        <h2 className="text-heading break-words" data-testid="video-title">
          {unescapeString(link.name) || t("untitled")}
        </h2>

        {link.description && (
          <p className="text-sm whitespace-pre-wrap break-words">
            {unescapeString(link.description)}
          </p>
        )}

        <div className="flex flex-wrap items-center gap-x-3 gap-y-2 text-xs">
          <Link
            href={`${isPublicRoute ? "/public" : ""}/collections/${
              link.collection.id
            }`}
            onClick={onClose}
            className="flex items-center gap-1 hover:opacity-70 duration-100"
          >
            <i
              className="bi-folder-fill text-base leading-none"
              style={{ color: link.collection.color }}
            ></i>
            {link.collection.name}
          </Link>
          {link.tags?.map((tag) =>
            isPublicRoute ? (
              <span key={tag.id} className="text-neutral">
                #{tag.name}
              </span>
            ) : (
              <Link
                key={tag.id}
                href={`/tags/${tag.id}`}
                onClick={onClose}
                className="text-neutral hover:opacity-70 duration-100"
              >
                #{tag.name}
              </Link>
            )
          )}
        </div>
      </div>
    </div>
  );
}
