import { expect, it } from "vitest";
import { isVideoLink } from "./isVideoLink";

it.each([
  "https://www.youtube.com/watch?v=example",
  "https://m.youtube.com/shorts/example",
  "https://youtu.be/example?t=10",
  "https://vimeo.com/123",
  "https://player.vimeo.com/video/123",
  "https://www.tiktok.com/@someone/video/123",
])("%s is a video", (url) => expect(isVideoLink(url)).toBe(true));

it.each([
  "https://www.youtube.com/@someone",
  "https://notyoutube.com/watch?v=example",
  "https://vimeo.com/features",
  "https://site.example/watch",
  "not an address",
  "",
  null,
  undefined,
])("%s is not a video", (url) => expect(isVideoLink(url)).toBe(false));
