import Link from "next/link";
import { useEffect, useState } from "react";
import { cn } from "@/lib/utils";

// Prototype only: which of the proposed layouts to show, kept by the
// prototype's bar. Removed once one is chosen.
export type TilesVariant = "current" | "a" | "b" | "c";
export const TILES_KEY = "tilesVariant";

export function useTilesVariant(): TilesVariant {
  const [variant, setVariant] = useState<TilesVariant>("current");
  useEffect(() => {
    const stored = localStorage.getItem(TILES_KEY) as TilesVariant | null;
    if (stored && ["a", "b", "c"].includes(stored)) setVariant(stored);
  }, []);
  return variant;
}

type Props = {
  name: string;
  value: number;
  icon: string;
  href?: string;
};

export default function dashboardItem({ name, value, icon }: Props) {
  return (
    <div className="flex items-center justify-between w-full rounded-xl border border-neutral-content p-3 bg-gradient-to-tr from-neutral-content/70 to-50% to-base-200">
      <div className="w-14 aspect-square flex justify-center items-center bg-primary/20 rounded-xl select-none">
        <i className={`${icon} text-primary text-3xl drop-shadow`}></i>
      </div>
      <div className="ml-4 flex flex-col justify-center">
        <p className="text-neutral text-xs tracking-wider text-right">{name}</p>
        <p className="text-display text-primary mt-0.5 text-right">
          {value || 0}
        </p>
      </div>
    </div>
  );
}

// A. One slim line: icon, number and name, no boxes. On a phone the name is
// hidden but still read out.
export function StatLine({ items }: { items: Props[] }) {
  return (
    <div className="flex items-center justify-between sm:justify-start sm:gap-8 h-8">
      {items.map(({ name, value, icon, href }) => (
        <Link
          key={name}
          href={href || "#"}
          aria-label={`${(value || 0).toLocaleString()} ${name}`}
          className="flex items-center gap-1.5 rounded-md px-1 hover:bg-neutral/20 transition-colors"
        >
          <i className={`${icon} text-primary text-lg`}></i>
          <span className="text-primary font-semibold">
            {(value || 0).toLocaleString()}
          </span>
          <span className="hidden sm:inline text-neutral text-sm">{name}</span>
        </Link>
      ))}
    </div>
  );
}

// B. Small tiles: the same four, about half the height, in one row (two by two
// is not needed, four fit even on a phone).
export function StatTiles({ items }: { items: Props[] }) {
  return (
    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
      {items.map(({ name, value, icon, href }) => (
        <Link
          key={name}
          href={href || "#"}
          className={cn(
            "flex items-center gap-2 min-w-0 rounded-lg border border-neutral-content px-3 h-10",
            "bg-gradient-to-tr from-neutral-content/70 to-50% to-base-200 hover:border-primary/50 transition-colors"
          )}
        >
          <i className={`${icon} text-primary text-lg shrink-0`}></i>
          <span className="text-primary font-semibold">
            {(value || 0).toLocaleString()}
          </span>
          <span className="text-neutral text-sm truncate">{name}</span>
        </Link>
      ))}
    </div>
  );
}
