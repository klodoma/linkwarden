import { describe, expect, it } from "vitest";
import { getYoutubeId } from "./youtubeId";

const ID = "dQw4w9WgXcQ";

describe("getYoutubeId", () => {
  it.each([
    `https://www.youtube.com/watch?v=${ID}`,
    `https://youtube.com/watch?v=${ID}&t=42s`,
    `https://www.youtube.com/watch?app=desktop&v=${ID}`,
    `https://www.youtube.com/watch?list=PL123&index=2&v=${ID}#t=1`,
    `https://m.youtube.com/watch?v=${ID}`,
    `https://music.youtube.com/watch?v=${ID}&list=RD1`,
    `https://www.youtube.com/watch/${ID}`,
    `https://youtu.be/${ID}`,
    `https://youtu.be/${ID}?si=abc&t=10`,
    `https://www.youtube.com/shorts/${ID}`,
    `https://youtube.com/shorts/${ID}?feature=share`,
    `https://m.youtube.com/shorts/${ID}/`,
    `https://www.youtube.com/live/${ID}?si=abc`,
    `https://www.youtube.com/embed/${ID}`,
    `https://www.youtube-nocookie.com/embed/${ID}`,
    `https://www.youtube.com/v/${ID}`,
  ])("finds the video in %s", (url) => {
    expect(getYoutubeId(url)).toBe(ID);
  });

  it.each([
    "https://www.youtube.com/",
    "https://www.youtube.com/@somebody",
    "https://www.youtube.com/playlist?list=PL123",
    "https://www.youtube.com/results?search_query=cats",
    "https://www.youtube.com/shorts/",
    "https://www.youtube.com/watch?v=short",
    // The shape of a video address, on another site
    `https://example.com/v/${ID}`,
    `https://example.com/watch?v=${ID}`,
    `https://notyoutube.com/watch?v=${ID}`,
    "not an address",
    "",
    null,
    undefined,
  ])("finds none in %s", (url) => {
    expect(getYoutubeId(url)).toBeNull();
  });
});
