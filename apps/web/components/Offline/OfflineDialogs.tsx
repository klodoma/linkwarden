import { useRef } from "react";
import toast from "react-hot-toast";
import { useTranslation } from "next-i18next";
import { ArchivedFormat } from "@linkwarden/types/global";
import { formatAvailable } from "@linkwarden/lib/formatStats";
import Modal from "@/components/Modal";
import { Button } from "@/components/ui/button";
import { Separator } from "@/components/ui/separator";
import unescapeString from "@/lib/client/unescapeString";
import { OfflineLink } from "./offline";
import { LinkOfflineState, useRetryOffline } from "./useOffline";

type Props = { link: OfflineLink; onClose: () => void };

/** Why a link has no copy, and what can be done about it. */
export function OfflineReasonModal({ link, onClose }: Props) {
  const { t } = useTranslation();
  const retry = useRetryOffline(link.id as number);
  const file = useRef<HTMLInputElement>(null);

  const waiting = link.offline?.state === "waiting";
  const reason = link.offline?.reason ?? "unreachable";
  const isVideo = reason === "video";

  const send = async (chosen?: File) => {
    try {
      await retry.mutateAsync(
        chosen && { kind: isVideo ? "video" : "picture", bytes: chosen.size }
      );
      toast.success(t(chosen ? "offline_file_added" : "offline_trying_again"));
      onClose();
    } catch (error: any) {
      toast.error(error.message);
    }
  };

  return (
    <Modal toggleModal={onClose}>
      <p className="text-heading mr-8">
        {t(waiting ? "offline_waiting" : `offline_reason_${reason}`)}
      </p>
      <Separator className="my-3" />
      <p className="text-primary break-words">{unescapeString(link.name)}</p>
      <p className="mt-2">
        {t(waiting ? "offline_waiting_desc" : `offline_reason_${reason}_desc`)}
      </p>

      {!waiting && reason !== "space" && (
        <>
          <input
            ref={file}
            type="file"
            className="hidden"
            accept={isVideo ? "video/*" : "image/*,application/pdf"}
            onChange={(e) => {
              const chosen = e.target.files?.[0];
              if (chosen) send(chosen);
            }}
          />
          <p className="mt-2 text-sm text-neutral">
            {t(isVideo ? "offline_add_video_desc" : "offline_add_picture_desc")}
          </p>
        </>
      )}

      <div className="flex flex-wrap justify-end gap-2 mt-5">
        {link.url && (
          <Button variant="ghost" asChild>
            <a href={link.url} target="_blank" rel="noreferrer">
              <i className="bi-box-arrow-up-right" />
              {t("offline_open_original")}
            </a>
          </Button>
        )}
        {!waiting && !isVideo && (
          <Button
            variant="metal"
            disabled={retry.isPending}
            onClick={() => send()}
          >
            <i className="bi-arrow-clockwise" />
            {t("try_again")}
          </Button>
        )}
        {!waiting && reason !== "space" && (
          <Button
            variant="primary"
            disabled={retry.isPending}
            onClick={() => file.current?.click()}
          >
            <i className={isVideo ? "bi-camera-video" : "bi-image"} />
            {t(isVideo ? "offline_add_video" : "offline_add_picture")}
          </Button>
        )}
      </div>
    </Modal>
  );
}

/** Where a saved video plays. */
export function OfflineVideoModal({ link, onClose }: Props) {
  const { t } = useTranslation();

  return (
    <Modal toggleModal={onClose} className="sm:max-w-3xl">
      <p className="text-heading mr-8 truncate">{unescapeString(link.name)}</p>
      <Separator className="my-3" />
      <video
        controls
        className="w-full aspect-video rounded-md bg-black"
        poster={
          formatAvailable(link, "preview")
            ? `/api/v1/archives/${link.id}?format=${ArchivedFormat.jpeg}&preview=true&updatedAt=${link.updatedAt}`
            : undefined
        }
      />
      {link.url && (
        <div className="flex justify-end mt-3">
          <Button variant="ghost" asChild>
            <a href={link.url} target="_blank" rel="noreferrer">
              <i className="bi-box-arrow-up-right" />
              {t("offline_open_original")}
            </a>
          </Button>
        </div>
      )}
    </Modal>
  );
}

/** The dialog a click on a link or its badge opened, if any. */
export default function OfflineDialogs({
  link,
  offline: { dialog, close },
}: {
  link: OfflineLink;
  offline: LinkOfflineState;
}) {
  if (dialog === "reason")
    return <OfflineReasonModal link={link} onClose={close} />;
  if (dialog === "video")
    return <OfflineVideoModal link={link} onClose={close} />;
  return null;
}
