import { useEffect, useState } from "react";
import { useTranslation } from "next-i18next";
import { Button } from "@/components/ui/button";
import { formatTime, parseTime } from "@/lib/client/videoTime";
import { cn } from "@/lib/utils";

export type Part = { from: number | null; to: number | null; on: boolean };

export const WHOLE: Part = { from: null, to: null, on: false };

export const isPart = (
  part: Part
): part is Part & { from: number; to: number } =>
  part.from !== null && part.to !== null && part.to > part.from;

const SPEEDS = [0.5, 0.75, 1];

/** Plays slower, and one part again and again. */
export default function Practice({
  time,
  speed,
  part,
  onSpeed,
  onPart,
}: {
  time: number;
  speed: number;
  part: Part;
  onSpeed: (speed: number) => void;
  onPart: (part: Part) => void;
}) {
  const { t } = useTranslation();

  // Repeats as soon as both ends are set
  const change = (ends: Partial<Part>) => {
    const next = { ...part, ...ends };
    onPart({ ...next, on: isPart(next) });
  };

  return (
    <div
      className="flex flex-wrap items-end gap-x-8 gap-y-4 rounded-lg bg-base-200 p-3"
      data-testid="video-practice"
    >
      <fieldset>
        <legend className="text-xs text-neutral mb-1">{t("speed")}</legend>
        <div className="flex gap-1">
          {SPEEDS.map((value) => (
            <Button
              key={value}
              variant={speed === value ? "primary" : "metal"}
              aria-pressed={speed === value}
              onClick={() => onSpeed(value)}
            >
              {value === 1 ? t("normal_speed") : `${value}×`}
            </Button>
          ))}
        </div>
      </fieldset>

      <fieldset>
        <legend className="text-xs text-neutral mb-1">
          {t("repeat_a_part")}
        </legend>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <End
            label={t("starts_here")}
            value={part.from}
            time={time}
            onChange={(from) => change({ from })}
          />
          <End
            label={t("ends_here")}
            value={part.to}
            time={time}
            onChange={(to) => change({ to })}
          />
          <Button
            variant={part.on ? "primary" : "metal"}
            aria-pressed={part.on}
            disabled={!isPart(part)}
            onClick={() => onPart({ ...part, on: !part.on })}
          >
            <i className="bi-repeat"></i>
            {t("repeat")}
          </Button>
        </div>
      </fieldset>
    </div>
  );
}

// A button that takes the video's time, and the time it took, to correct
function End({
  label,
  value,
  time,
  onChange,
}: {
  label: string;
  value: number | null;
  time: number;
  onChange: (value: number | null) => void;
}) {
  const shown = value === null ? "" : formatTime(value);
  const [text, setText] = useState(shown);
  useEffect(() => setText(shown), [shown]);

  const enter = () => {
    const entered = text.trim() ? parseTime(text) : null;
    if (text.trim() && entered === null) setText(shown);
    else if (entered !== value) onChange(entered);
  };

  return (
    <span className="flex">
      <Button
        variant="metal"
        className="rounded-r-none"
        onClick={() => onChange(time)}
      >
        {label}
      </Button>
      <input
        value={text}
        aria-label={label}
        placeholder="0:00"
        inputMode="text"
        className={cn(
          "w-16 h-10 px-2 text-center text-sm tabular-nums rounded-r-md outline-none",
          "bg-base-100 border border-l-0 border-neutral/30 focus:border-primary"
        )}
        onChange={(e) => setText(e.target.value)}
        onBlur={enter}
        onKeyDown={(e) => e.key === "Enter" && enter()}
      />
    </span>
  );
}
