import { useState } from "react";
import { useTranslation } from "next-i18next";
import Modal from "@/components/Modal";
import { Button } from "@/components/ui/button";
import { Separator } from "@/components/ui/separator";
import { CollectionOffline, formatBytes } from "./offline";
import { useOfflineDownload } from "./useOffline";

/** A whole collection as one file that opens without Linkwarden. */
export default function OfflineDownloadModal({
  collectionId,
  name,
  offline,
  onClose,
}: {
  collectionId: number;
  name: string;
  offline: CollectionOffline;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const [started, setStarted] = useState(false);
  const { data: download, error } = useOfflineDownload(collectionId, started);

  const missing = offline.failed + offline.waiting + offline.linkOnly;
  const ready = download?.state === "ready";

  return (
    <Modal toggleModal={onClose}>
      <p className="text-heading mr-8">{t("offline_download")}</p>
      <Separator className="my-3" />

      <p>{t("offline_download_desc")}</p>
      <ul className="rounded-lg bg-base-200 p-3 my-3 text-sm flex flex-col gap-1">
        {[
          ["bi-file-earmark-zip", `${name}.zip`, ""],
          ["bi-filetype-html", "index.html", t("offline_download_index")],
          ["bi-folder", "links/", t("offline_download_folders")],
        ].map(([icon, file, use], i) => (
          <li key={file} className={i ? "ml-5" : undefined}>
            <i className={`${icon} text-neutral mr-2`} />
            <span className="break-words">{file}</span>
            {use && <span className="text-neutral"> · {use}</span>}
          </li>
        ))}
      </ul>

      {missing > 0 && (
        <p className="text-sm text-neutral">
          {t("offline_download_missing", { count: missing })}
        </p>
      )}

      {started && !error && (
        <div className="mt-3">
          <progress
            className="progress progress-primary w-full"
            value={download?.progress ?? 0}
            max={100}
          />
          <p className="text-sm text-neutral">
            {t(ready ? "offline_download_ready" : "offline_download_preparing")}
          </p>
        </div>
      )}
      {error && <p className="text-error mt-3">{error.message}</p>}

      <div className="flex justify-end mt-4">
        {ready ? (
          <Button variant="primary" onClick={onClose}>
            <i className="bi-download" />
            {t("offline_download_save", { size: formatBytes(download.bytes) })}
          </Button>
        ) : (
          <Button
            variant="primary"
            disabled={started || !offline.saved}
            onClick={() => setStarted(true)}
          >
            {t("offline_download_prepare", {
              size: formatBytes(offline.bytes),
            })}
          </Button>
        )}
      </div>
    </Modal>
  );
}
