import { useEffect, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useTranslation } from "next-i18next";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { CollectionOffline, formatBytes } from "./offline";
import OfflineDownloadModal from "./OfflineDownloadModal";
import OfflineSettingsModal from "./OfflineSettingsModal";

/** Online / Offline: what a click on a link of the collection opens. */
export function OfflineSwitch({
  offline,
  setOffline,
}: {
  offline: boolean;
  setOffline: (offline: boolean) => void;
}) {
  const { t } = useTranslation();

  return (
    <div
      role="group"
      aria-label={t("offline_switch_label")}
      className="flex rounded-lg bg-base-300 p-1 w-full sm:w-auto"
    >
      {[false, true].map((value) => (
        <button
          key={String(value)}
          type="button"
          aria-pressed={offline === value}
          onClick={() => setOffline(value)}
          className={cn(
            "flex-1 px-3 py-1 rounded-md text-sm whitespace-nowrap duration-100",
            offline === value
              ? "bg-primary text-primary-foreground"
              : "hover:bg-neutral/20"
          )}
        >
          <i className={cn(value ? "bi-hdd" : "bi-globe", "mr-2")} />
          {t(value ? "offline" : "online")}
        </button>
      ))}
    </div>
  );
}

/** How many links of a collection have a copy, and the space these take. */
export default function OfflineBar({
  collectionId,
  name,
  offline,
  canChange,
  mode,
  setMode,
}: {
  collectionId: number;
  name: string;
  offline: CollectionOffline;
  canChange: boolean;
  /** Left out where the collection has no switch Online / Offline. */
  mode?: boolean;
  setMode?: (offline: boolean) => void;
}) {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const [dialog, setDialog] = useState<"settings" | "download" | null>(null);

  const { saved, waiting, failed, linkOnly, bytes } = offline;
  const total = saved + waiting + failed + linkOnly;

  // The badges in the list follow the numbers here
  const lastSaved = useRef(saved);
  useEffect(() => {
    if (lastSaved.current === saved) return;
    lastSaved.current = saved;
    queryClient.invalidateQueries({ queryKey: ["links"] });
  }, [saved, queryClient]);

  const counts = [
    { key: "saved", count: saved, color: "bg-success" },
    { key: "waiting", count: waiting, color: "bg-neutral" },
    { key: "failed", count: failed, color: "bg-error" },
    { key: "link_only", count: linkOnly, color: "bg-neutral/40" },
  ].filter(({ key, count }) => count > 0 || key === "saved");

  return (
    <div
      data-testid="offline-bar"
      className="rounded-xl border border-neutral-content bg-base-200 p-3 flex flex-col gap-3"
    >
      <div className="flex flex-wrap items-center gap-3">
        <div className="flex-1 min-w-[14rem]">
          <p className="text-sm font-medium">
            {t("offline_copies")}
            <span className="font-normal text-neutral">
              {" "}
              · {formatBytes(bytes)}
              {offline.through &&
                ` · ${t("offline_through", { name: offline.through.name })}`}
            </span>
          </p>
          <p className="flex flex-wrap gap-x-4 text-sm mt-1">
            {counts.map(({ key, count, color }) => (
              <span key={key} className="flex items-center gap-1.5">
                <span className={cn("w-2 h-2 rounded-full", color)} />
                {t(`offline_count_${key}`, { count })}
              </span>
            ))}
          </p>
        </div>

        {setMode && <OfflineSwitch offline={!!mode} setOffline={setMode} />}

        <div className="flex gap-2">
          <Button
            variant="metal"
            size="sm"
            className="h-8"
            disabled={!saved}
            onClick={() => setDialog("download")}
          >
            <i className="bi-download" />
            {t("download")}
          </Button>
          {canChange && (
            <Button
              variant="ghost"
              size="icon"
              title={t("offline_settings")}
              aria-label={t("offline_settings")}
              onClick={() => setDialog("settings")}
            >
              <i className="bi-gear text-neutral text-lg" />
            </Button>
          )}
        </div>
      </div>

      {total > 0 && (
        <div className="h-1.5 rounded-full overflow-hidden flex bg-neutral-content">
          {counts.map(({ key, count, color }) => (
            <div
              key={key}
              className={cn(color, "duration-300")}
              style={{ width: `${(count / total) * 100}%` }}
            />
          ))}
        </div>
      )}

      {dialog === "settings" && (
        <OfflineSettingsModal
          collectionId={collectionId}
          offline={offline}
          onClose={() => setDialog(null)}
        />
      )}
      {dialog === "download" && (
        <OfflineDownloadModal
          collectionId={collectionId}
          name={name}
          offline={offline}
          onClose={() => setDialog(null)}
        />
      )}
    </div>
  );
}
