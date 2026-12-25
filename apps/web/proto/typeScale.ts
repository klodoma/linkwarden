// A proposed type scale, shown on top of today's, only in the prototype.
// "current" adds nothing, so the prototype looks exactly like the app. The
// others restyle the text classes the app already uses: Tailwind's sizes are
// fixed values in this version, so the switch overrides the classes, each
// responsive variant in its own breakpoint, in the order Tailwind emits them.

export const TYPE_KEY = "proto.type";

export type TypeScaleId = "current" | "shared" | "shared-12";

type Size = [px: number, linePx: number];

type Scale = {
  id: TypeScaleId;
  title: string;
  hint: string;
  // Desktop sizes; the phone sizes below replace some of them
  sizes?: Record<string, Size>;
  phone?: Record<string, Size>;
};

const SHARED_SIZES: Record<string, Size> = {
  xs: [13, 18],
  sm: [14, 20],
  base: [16, 24],
  lg: [18, 28],
  xl: [20, 28],
  "2xl": [24, 32],
  "3xl": [30, 36],
  "4xl": [36, 40],
  "5xl": [48, 48],
  "6xl": [60, 60],
  heading: [18, 26],
  title: [24, 32],
  display: [30, 36],
};

// UI text one pixel up on a phone; titles and headings stay as they are
const SHARED_PHONE: Record<string, Size> = {
  xs: [13, 18],
  sm: [15, 22],
  lg: [19, 28],
};

export const TYPE_SCALES: Scale[] = [
  {
    id: "current",
    title: "Current",
    hint: "The text as the app has it now",
  },
  {
    id: "shared",
    title: "Shared scale",
    hint: "Inter, 14 px text, 13 px smallest, one pixel larger on a phone",
    sizes: SHARED_SIZES,
    phone: SHARED_PHONE,
  },
  {
    id: "shared-12",
    title: "Shared, 12 px small",
    hint: "The same, with 12 px small text on a computer",
    sizes: { ...SHARED_SIZES, xs: [12, 16] },
    phone: SHARED_PHONE,
  },
];

export const typeScaleById = (id: string | null | undefined) =>
  TYPE_SCALES.find((scale) => scale.id === id) ?? TYPE_SCALES[0];

const PHONE =
  "(max-width: 767.98px), (orientation: landscape) and (max-height: 500px) and (pointer: coarse)";

// Tailwind's breakpoints, smallest first
const BREAKPOINTS: [prefix: string, minPx: number][] = [
  ["sm", 640],
  ["md", 768],
  ["lg", 1024],
  ["xl", 1280],
  ["2xl", 1536],
];

const rem = (px: number) => `${px / 16}rem`;

const rules = (sizes: Record<string, Size>, prefix = "") =>
  Object.entries(sizes)
    .map(([name, [px, line]]) => {
      const cls = `${prefix ? `${prefix}\\:` : ""}text-${name}`.replace(
        /^(\d)/,
        "\\3$1 "
      );
      return `:where(html[data-type-scale]) .${cls} { font-size: ${rem(
        px
      )}; line-height: ${rem(line)}; }`;
    })
    .join("\n");

export function typeScaleCss(id: TypeScaleId): string {
  const scale = typeScaleById(id);
  if (!scale.sizes) return "";

  return [
    `html[data-type-scale] body {
      font-family: "Inter Variable", "Inter", ui-sans-serif, system-ui, sans-serif;
      font-size: 0.875rem;
      line-height: 1.25rem;
      font-feature-settings: "cv11";
    }`,
    rules(scale.sizes),
    // Section titles (PageHeader's small form) have no size and follow the
    // body; in the proposal they take the heading size
    `:where(html[data-type-scale]) .drop-shadow + div > p.font-semibold { font-size: ${rem(
      18
    )}; line-height: ${rem(26)}; }`,
    `@media ${PHONE} {
      ${rules(scale.phone ?? {})}
      html[data-type-scale] body { font-size: 0.9375rem; line-height: 1.375rem; }
      html[data-type-scale] input, html[data-type-scale] textarea, html[data-type-scale] select { font-size: 1rem; }
    }`,
    ...BREAKPOINTS.map(
      ([prefix, min]) =>
        `@media (min-width: ${min}px) {\n${rules(scale.sizes!, prefix)}\n}`
    ),
  ].join("\n");
}
