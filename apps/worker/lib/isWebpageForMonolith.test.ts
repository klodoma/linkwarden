import { describe, expect, it } from "vitest";
import { isWebpageForMonolith } from "./isWebpageForMonolith";

describe("isWebpageForMonolith", () => {
  it.each([
    "https://x.com/someone/status/1",
    "https://www.x.com/someone",
    "https://m.youtube.com/watch?v=abcdefghijk",
    "https://youtu.be/abcdefghijk",
    "https://WWW.Instagram.com/p/1",
  ])("skips %s", (url) => {
    expect(isWebpageForMonolith(url)).toBe(false);
  });

  it.each([
    "https://www.netflix.com/title/1",
    "https://dropbox.com/s/1",
    "https://a.x.com.example.org/",
    "https://example.com/x.com",
  ])("copies %s", (url) => {
    expect(isWebpageForMonolith(url)).toBe(true);
  });

  it("skips what is not a URL", () => {
    expect(isWebpageForMonolith("not a url")).toBe(false);
  });
});
