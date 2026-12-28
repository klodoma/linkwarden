import { useTranslation } from "next-i18next";
import { cn } from "@/lib/utils";
import { formatBytes, OfflineKind } from "./offline";
import { LinkOfflineState } from "./useOffline";

export const KIND_ICONS: Record<OfflineKind, string> = {
  page: "bi-filetype-html",
  text: "bi-file-earmark-text",
  picture: "bi-file-earmark-image",
  file: "bi-file-earmark-pdf",
  video: "bi-play-btn",
};

/** Says whether a link's copy is saved. A click opens it, or says why not. */
export default function OfflineBadge({
  offline: { copy, openCopy },
}: {
  offline: LinkOfflineState;
}) {
  const { t } = useTranslation();
  if (!copy) return null;

  const { state, kind, bytes, reason } = copy;
  // A video that stays at its site is no failure, so it isn't shown as one
  const failed = state === "failed" && reason !== "video";

  return (
    <button
      type="button"
      data-testid={`offline-${state}`}
      onClick={(e) => {
        e.stopPropagation();
        openCopy();
      }}
      title={t(state === "saved" ? "offline_open_copy" : "offline_why")}
      className={cn(
        "flex items-center gap-1 text-xs text-left w-fit max-w-full hover:opacity-70 duration-100",
        failed ? "text-error" : "text-neutral"
      )}
    >
      <i
        className={cn(
          "leading-none text-sm",
          state === "saved"
            ? `${KIND_ICONS[kind]} text-success`
            : state === "waiting"
              ? "bi-hourglass-split"
              : failed
                ? "bi-exclamation-triangle"
                : KIND_ICONS.video
        )}
      />
      <span className="truncate">
        {state === "saved"
          ? `${t(`offline_kind_${kind}`)} · ${formatBytes(bytes)}`
          : state === "waiting"
            ? t("offline_waiting")
            : t(`offline_reason_${reason}`)}
      </span>
    </button>
  );
}
