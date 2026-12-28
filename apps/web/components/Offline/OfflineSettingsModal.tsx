import { useState } from "react";
import toast from "react-hot-toast";
import { useTranslation } from "next-i18next";
import Checkbox from "@/components/Checkbox";
import Modal from "@/components/Modal";
import { Button } from "@/components/ui/button";
import { Separator } from "@/components/ui/separator";
import { CollectionOffline, formatBytes, OfflineSpace } from "./offline";
import { KIND_ICONS } from "./OfflineBadge";
import { useSetCollectionOffline } from "./useOffline";

/** How much of the limit is used, and what this choice adds to it. */
export function SpaceBar({
  space,
  adds = 0,
}: {
  space: OfflineSpace;
  adds?: number;
}) {
  const { t } = useTranslation();
  const percent = (bytes: number) => Math.min(100, (bytes / space.limit) * 100);
  const tooMuch = space.used + adds > space.limit || adds > space.free;

  return (
    <div>
      <div className="h-2 rounded-full bg-neutral-content overflow-hidden flex">
        <div
          className="bg-primary"
          style={{ width: `${percent(space.used)}%` }}
        />
        <div
          className={tooMuch ? "bg-error" : "bg-primary/40"}
          style={{ width: `${percent(adds)}%`, minWidth: adds ? 3 : 0 }}
        />
      </div>
      <p className="text-xs text-neutral mt-1">
        {t("offline_space_used", {
          used: formatBytes(space.used),
          limit: formatBytes(space.limit),
        })}
      </p>
    </div>
  );
}

/** The choice to keep offline copies of a collection. */
export default function OfflineSettingsModal({
  collectionId,
  offline,
  onClose,
}: {
  collectionId: number;
  offline: CollectionOffline;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const save = useSetCollectionOffline(collectionId);

  // Opened while it is off, it is opened to switch it on
  const [enabled, setEnabled] = useState(true);
  const [includeSubcollections, setIncludeSubcollections] = useState(
    offline.enabled ? offline.includeSubcollections : offline.subcollections > 0
  );
  const [deleteCopies, setDeleteCopies] = useState(false);

  const estimate = offline.estimate[includeSubcollections ? "all" : "own"];
  const adds = offline.enabled ? 0 : estimate.bytes;
  const tooMuch =
    enabled &&
    (offline.space.used + adds > offline.space.limit ||
      adds > offline.space.free);
  const switchingOff = offline.enabled && !enabled;

  const submit = async () => {
    try {
      await save.mutateAsync({
        enabled,
        includeSubcollections,
        ...(switchingOff && { deleteCopies }),
      });
      toast.success(t(enabled ? "offline_is_on" : "offline_is_off"));
      onClose();
    } catch (error: any) {
      toast.error(error.message);
    }
  };

  return (
    <Modal toggleModal={onClose}>
      <p className="text-heading mr-8">{t("offline_keep_copies")}</p>
      <Separator className="my-3" />

      {offline.through ? (
        <p>{t("offline_on_through", { name: offline.through.name })}</p>
      ) : (
        <div className="flex flex-col gap-3">
          <label className="flex items-start justify-between gap-4 cursor-pointer">
            <span>
              {t("offline_switch")}
              <span className="block text-sm text-neutral">
                {t("offline_switch_desc")}
              </span>
            </span>
            <input
              type="checkbox"
              role="switch"
              className="toggle toggle-primary shrink-0"
              checked={enabled}
              onChange={() => setEnabled(!enabled)}
            />
          </label>

          {enabled && offline.subcollections > 0 && (
            <Checkbox
              className="!p-0"
              label={t("offline_with_subcollections", {
                count: offline.subcollections,
              })}
              state={includeSubcollections}
              onClick={() => setIncludeSubcollections(!includeSubcollections)}
            />
          )}

          {enabled && (
            <div className="rounded-lg bg-base-200 p-3 flex flex-col gap-2">
              <p>
                {t("offline_estimate", {
                  size: formatBytes(estimate.bytes),
                  count: estimate.links,
                })}
              </p>
              <ul className="text-sm flex flex-col gap-1">
                {estimate.kinds.map(({ kind, links, bytes }) => (
                  <li key={kind} className="flex gap-2">
                    <i className={`${KIND_ICONS[kind]} text-neutral`} />
                    <span className="flex-1">
                      {t(`offline_estimate_${kind}`, { count: links })}
                    </span>
                    <span className="text-neutral whitespace-nowrap">
                      {bytes
                        ? formatBytes(bytes)
                        : t("offline_stays_at_its_site")}
                    </span>
                  </li>
                ))}
              </ul>
              <SpaceBar space={offline.space} adds={adds} />
            </div>
          )}

          {tooMuch && (
            <p className="text-error text-sm">
              <i className="bi-exclamation-triangle mr-2" />
              {t("offline_too_much")}
            </p>
          )}

          {switchingOff && (
            <fieldset className="rounded-lg bg-base-200 p-3 flex flex-col gap-2">
              <legend className="sr-only">{t("offline_switch_off")}</legend>
              {[false, true].map((choice) => (
                <label
                  key={String(choice)}
                  className="flex items-center gap-2 cursor-pointer"
                >
                  <input
                    type="radio"
                    name="offline-copies"
                    className="radio radio-primary radio-sm"
                    checked={deleteCopies === choice}
                    onChange={() => setDeleteCopies(choice)}
                  />
                  {t(
                    choice ? "offline_delete_copies" : "offline_leave_copies",
                    {
                      size: formatBytes(offline.bytes),
                    }
                  )}
                </label>
              ))}
            </fieldset>
          )}

          <Button
            variant={switchingOff && deleteCopies ? "destructive" : "primary"}
            className="ml-auto"
            disabled={save.isPending || tooMuch}
            onClick={submit}
          >
            {t(
              switchingOff
                ? "offline_switch_off"
                : offline.enabled
                  ? "save_changes"
                  : "offline_switch_on"
            )}
          </Button>
        </div>
      )}
    </Modal>
  );
}
