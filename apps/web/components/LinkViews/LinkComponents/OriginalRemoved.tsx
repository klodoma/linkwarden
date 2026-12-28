import { LinkIncludingShortenedCollectionAndTags } from "@linkwarden/types/global";
import { useTranslation } from "next-i18next";
import React from "react";

/** Says that what a link leads to was taken down, where that is known. */
function OriginalRemoved({
  link,
}: {
  link: Pick<LinkIncludingShortenedCollectionAndTags, "originalRemovedAt">;
}) {
  const { t } = useTranslation();

  if (!link.originalRemovedAt) return null;

  return (
    <p className="flex items-center gap-1 w-fit text-xs text-base-content select-none">
      <i className="bi-slash-circle leading-none w-[18px] text-center text-error"></i>
      {t("original_removed")}
    </p>
  );
}

export default React.memo(OriginalRemoved);
