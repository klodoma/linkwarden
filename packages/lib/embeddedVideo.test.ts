import { describe, expect, it } from "vitest";
import { getEmbeddedVideo, getPlayerUrl } from "./embeddedVideo";

const ID = "dQw4w9WgXcQ";
const ORIGIN = "https://links.example";

describe("getEmbeddedVideo", () => {
  it.each([
    [`https://www.youtube.com/watch?v=${ID}`, 0],
    [`https://www.youtube.com/watch?v=${ID}&t=90`, 90],
    [`https://www.youtube.com/watch?v=${ID}&t=90s`, 90],
    [`https://youtu.be/${ID}?t=1m30s`, 90],
    [`https://youtu.be/${ID}?si=abc&t=1h2m3s`, 3723],
    [`https://www.youtube.com/embed/${ID}?start=42`, 42],
    [`https://www.youtube.com/watch?v=${ID}#t=2m`, 120],
    [`https://www.youtube.com/watch?v=${ID}&t=soon`, 0],
  ])("starts %s at %i seconds", (url, start) => {
    expect(getEmbeddedVideo(url)).toEqual({
      site: "YouTube",
      id: ID,
      start,
      upright: false,
    });
  });

  it("takes the current video of a playlist", () => {
    const url = `https://www.youtube.com/watch?list=PL1&index=3&v=${ID}`;
    expect(getEmbeddedVideo(url)?.id).toBe(ID);
  });

  it("knows a short is upright", () => {
    const url = `https://www.youtube.com/shorts/${ID}`;
    expect(getEmbeddedVideo(url)?.upright).toBe(true);
  });

  it.each([
    ["https://vimeo.com/123456", undefined],
    ["https://vimeo.com/123456/abc123def0", "abc123def0"],
    ["https://player.vimeo.com/video/123456?h=abc123def0", "abc123def0"],
  ])("finds the Vimeo video in %s", (url, key) => {
    expect(getEmbeddedVideo(url)).toMatchObject({
      site: "Vimeo",
      id: "123456",
      key,
    });
  });

  it.each([
    "https://www.youtube.com/playlist?list=PL1",
    "https://www.youtube.com/@somebody",
    "https://vimeo.com/somebody",
    "https://notvimeo.com/123456",
    "https://www.dailymotion.com/video/x1",
    "javascript:alert(1)",
    `javascript://www.youtube.com/watch?v=${ID}&x=%0aalert(1)`,
    "javascript://vimeo.com/123456?%0aalert(1)",
    "not an address",
    "",
    null,
  ])("finds none in %s", (url) => {
    expect(getEmbeddedVideo(url)).toBeNull();
  });
});

describe("getPlayerUrl", () => {
  const player = (url: string) =>
    new URL(getPlayerUrl(getEmbeddedVideo(url)!, ORIGIN));

  it("opens YouTube's player without cookies, at the start time", () => {
    const url = player(`https://youtu.be/${ID}?t=90`);
    expect(url.origin + url.pathname).toBe(
      `https://www.youtube-nocookie.com/embed/${ID}`
    );
    expect(url.searchParams.get("start")).toBe("90");
    expect(url.searchParams.get("origin")).toBe(ORIGIN);
  });

  it("leaves YouTube's controls alone", () => {
    const url = player(`https://youtu.be/${ID}`);
    expect(url.searchParams.has("controls")).toBe(false);
    expect(url.searchParams.has("start")).toBe(false);
  });

  it("opens Vimeo's player with an unlisted video's key", () => {
    const url = player("https://vimeo.com/123456/abc123def0#t=30s");
    expect(url.origin + url.pathname).toBe(
      "https://player.vimeo.com/video/123456"
    );
    expect(url.searchParams.get("h")).toBe("abc123def0");
    expect(url.hash).toBe("#t=30s");
  });
});
