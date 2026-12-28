import { describe, expect, it } from "vitest";
import { pageCopyShowsNothing } from "./pageCopies";

describe("pageCopyShowsNothing", () => {
  it.each([
    "https://www.youtube.com/watch?v=abcdefghijk",
    "https://youtube.com/shorts/abcdefghijk",
    "https://youtu.be/abcdefghijk",
    "https://x.com/someone/status/20",
    "https://twitter.com/someone/status/20",
  ])("is so for %s", (url) => {
    expect(pageCopyShowsNothing(url)).toBe(true);
  });

  it.each([
    "https://www.youtube.com/@someone",
    "https://x.com/someone",
    "https://example.com/watch?v=abcdefghijk",
    null,
  ])("isn't so for %s", (url) => {
    expect(pageCopyShowsNothing(url)).toBe(false);
  });
});
