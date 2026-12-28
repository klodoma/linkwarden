import { expect, it } from "vitest";
import { ArchivedFormat } from "@linkwarden/types/global";
import { formatBytes, formatOf, OfflineKind } from "./offline";

it.each([
  [0, "0 KB"],
  [412_000, "412 KB"],
  [999_600, "1 MB"],
  [1_940_000, "1.9 MB"],
  [41_300_000, "41 MB"],
  [2_000_000_000, "2 GB"],
])("shows %i bytes as %s", (bytes, shown) => {
  expect(formatBytes(bytes)).toBe(shown);
});

const link = (kind: OfflineKind, change = {}) =>
  ({
    type: "url",
    image: "archives/1/1.png",
    pdf: "archives/1/1.pdf",
    readable: "archives/1/1.json",
    monolith: "archives/1/1.html",
    offline: { state: "saved", kind, bytes: 1 },
    ...change,
  }) as any;

it("opens each kind of copy in the format that suits it", () => {
  expect(formatOf(link("page"))).toBe(ArchivedFormat.monolith);
  expect(formatOf(link("page", { monolith: "unavailable" }))).toBe(
    ArchivedFormat.readability
  );
  expect(formatOf(link("text"))).toBe(ArchivedFormat.readability);
  expect(formatOf(link("picture"))).toBe(ArchivedFormat.png);
  expect(formatOf(link("file", { type: "pdf" }))).toBe(ArchivedFormat.pdf);
  expect(formatOf(link("file", { type: "image" }))).toBe(ArchivedFormat.png);
  expect(formatOf(link("video"))).toBeNull();
});
