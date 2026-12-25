import { useTranslation } from "next-i18next";
import { Button } from "./ui/button";

type Props = {
  onRetry: () => void;
  // One line, for the menu
  compact?: boolean;
};

/** Shown in place of a list the server did not answer for. */
export default function LoadFailed({ onRetry, compact }: Props) {
  const { t } = useTranslation();

  if (compact)
    return (
      <p
        role="alert"
        className="text-neutral text-xs font-semibold w-full px-2"
      >
        {t("load_failed_short")}{" "}
        <button
          type="button"
          onClick={onRetry}
          className="text-primary hover:underline"
        >
          {t("try_again")}
        </button>
      </p>
    );

  return (
    <div
      role="alert"
      className="grow flex flex-col gap-2 justify-center w-full mx-auto p-10"
    >
      <i className="bi-cloud-slash mx-auto text-6xl text-neutral"></i>
      <p className="text-center text-lg">{t("load_failed")}</p>
      <p className="text-center mx-auto max-w-96 w-fit text-neutral text-sm">
        {t("load_failed_desc")}
      </p>
      <Button className="mx-auto mt-5" variant="primary" onClick={onRetry}>
        <i className="bi-arrow-clockwise text-xl" />
        {t("try_again")}
      </Button>
    </div>
  );
}
