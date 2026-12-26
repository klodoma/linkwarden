import { useEffect, useState } from "react";
import { useTranslation } from "next-i18next";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";

/** What lib/release.js read when the app was built. */
export type Release = {
  environment?: string;
  branch?: string;
  tag?: string;
  version?: string;
  commit?: string;
  commit_short?: string;
  deployed_at?: string;
  dirty?: boolean;
};

const BUILT: Release = JSON.parse(process.env.release || "{}");

function age(since: string, now: number) {
  const seconds = (now - Date.parse(since)) / 1000;
  if (seconds < 90) return "just now";
  if (seconds < 3600) return `${Math.round(seconds / 60)}m ago`;
  if (seconds < 86400) return `${Math.round(seconds / 3600)}h ago`;
  return `${Math.round(seconds / 86400)}d ago`;
}

/**
 * What is rolled out, at the foot of the side menu: the environment, coloured
 * unless it is production, with its tag or branch; the release, its commit and
 * age; and Linkwarden's own version.
 */
export default function ReleaseInfo({
  release = BUILT,
  collapsed,
}: {
  release?: Release;
  collapsed?: boolean;
}) {
  const { t } = useTranslation();

  // Only in the browser, whose clock is not the server's
  const [now, setNow] = useState<number>();
  useEffect(() => {
    setNow(Date.now());
    const timer = setInterval(() => setNow(Date.now()), 30_000);
    return () => clearInterval(timer);
  }, []);

  const { commit, deployed_at } = release;
  const environment = release.environment ?? "unknown environment";
  const color =
    environment === "production"
      ? "text-base-content"
      : "text-yellow-700 dark:text-yellow-500";

  const source = commit ? release.tag ?? release.branch : "version unavailable";
  const details =
    commit &&
    [
      release.version ?? "no release",
      release.commit_short,
      release.dirty
        ? "uncommitted"
        : deployed_at && now && age(deployed_at, now),
    ]
      .filter(Boolean)
      .join(" · ");
  const linkwarden = t("linkwarden_version", { version: process.env.version });

  const lines = (
    <>
      <div className="truncate">
        <span className={color}>{environment}</span>
        {source && ` · ${source}`}
      </div>
      {details && <div className="truncate">{details}</div>}
      <div className="truncate">{linkwarden}</div>
    </>
  );

  if (collapsed)
    return (
      <TooltipProvider>
        <Tooltip>
          <TooltipTrigger
            data-testid="release-info"
            aria-label={[environment, source, details, linkwarden]
              .filter(Boolean)
              .join(" · ")}
            className="shrink-0 self-center p-1 mt-1"
          >
            <i className={cn("bi-info-circle text-sm leading-none", color)} />
          </TooltipTrigger>
          <TooltipContent side="right" className="text-xs">
            {lines}
          </TooltipContent>
        </Tooltip>
      </TooltipProvider>
    );

  return (
    <div
      data-testid="release-info"
      className="shrink-0 border-t border-neutral-content mt-1 px-2 py-1.5 text-xs text-neutral"
      title={[
        source && `${environment} · ${source}`,
        commit,
        deployed_at && `released ${new Date(deployed_at).toLocaleString()}`,
      ]
        .filter(Boolean)
        .join("\n")}
    >
      {lines}
    </div>
  );
}
