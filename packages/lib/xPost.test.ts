import { describe, expect, it } from "vitest";
import { getXPostId, hasXPostPreview, isXUrl, parseXPost } from "./xPost";

describe("getXPostId", () => {
  it.each([
    "https://x.com/someone/status/20",
    "https://www.x.com/someone/status/20?s=46&t=abc",
    "https://twitter.com/someone/status/20",
    "https://mobile.twitter.com/someone/status/20/",
    "https://x.com/someone/status/20/photo/1",
    "https://x.com/i/status/20",
    "https://x.com/i/web/status/20",
    "https://twitter.com/someone/statuses/20",
  ])("finds the post in %s", (url) => {
    expect(getXPostId(url)).toBe("20");
  });

  it.each([
    "https://x.com/someone",
    "https://x.com/home",
    "https://x.com/someone/status/",
    "https://x.com/someone/status/20abc",
    "https://example.com/someone/status/20",
    "https://netflix.com/someone/status/20",
    "not an address",
    null,
  ])("finds none in %s", (url) => {
    expect(getXPostId(url)).toBeNull();
  });

  it("tells X from sites whose name ends like it", () => {
    expect(isXUrl("https://x.com/someone")).toBe(true);
    expect(isXUrl("https://netflix.com/")).toBe(false);
    expect(isXUrl("https://help.x.com/")).toBe(false);
  });
});

describe("hasXPostPreview", () => {
  const link = {
    url: "https://x.com/someone/status/20",
    preview: "archives/preview/1/2.jpeg",
    icon: null,
  };

  it("is so for a post with a preview", () => {
    expect(hasXPostPreview(link)).toBe(true);
  });

  it.each([
    ["one without a preview", { preview: "unavailable" }],
    ["one whose preview is being made", { preview: null }],
    ["one the user gave an icon", { icon: "Star" }],
    ["another page on X", { url: "https://x.com/someone" }],
    ["another site", { url: "https://example.com/someone/status/20" }],
  ])("isn't so for %s", (_, more) => {
    expect(hasXPostPreview({ ...link, ...more })).toBe(false);
  });
});

describe("parseXPost", () => {
  const user = {
    name: "Made Up",
    screen_name: "madeup",
    profile_image_url_https:
      "https://pbs.twimg.com/profile_images/1/a_normal.jpg",
  };
  const answer = (more: object = {}) => ({
    __typename: "Tweet",
    text: "Hello",
    user,
    ...more,
  });

  it("takes the post's own picture", () => {
    expect(
      parseXPost(
        answer({
          text: "@somebody 👋 Look &amp; see https://t.co/abc",
          display_text_range: [10, 26],
          entities: { media: [{ url: "https://t.co/abc" }] },
          mediaDetails: [
            { media_url_https: "https://pbs.twimg.com/media/A.jpg" },
            { media_url_https: "https://pbs.twimg.com/media/B.jpg" },
          ],
        })
      )
    ).toEqual({
      name: "Made Up",
      handle: "madeup",
      text: "👋 Look & see",
      picture: "https://pbs.twimg.com/media/A.jpg?name=medium",
      avatar: "https://pbs.twimg.com/profile_images/1/a_400x400.jpg",
    });
  });

  it("writes links in the text as X shows them", () => {
    expect(
      parseXPost(
        answer({
          text: "Read https://t.co/abc",
          entities: {
            urls: [{ url: "https://t.co/abc", display_url: "example.com/a" }],
          },
        })
      )
    ).toMatchObject({ text: "Read example.com/a", picture: null });
  });

  it("leaves out a picture the embed asks before showing", () => {
    expect(
      parseXPost(
        answer({
          possibly_sensitive: true,
          mediaDetails: [
            { media_url_https: "https://pbs.twimg.com/media/A.jpg" },
          ],
        })
      )?.picture
    ).toBeNull();
  });

  it("takes pictures from X's picture host only", () => {
    const post = parseXPost(
      answer({
        user: { ...user, profile_image_url_https: "https://example.com/a.jpg" },
        mediaDetails: [{ media_url_https: "http://127.0.0.1/a.jpg" }],
      })
    );
    expect(post).toMatchObject({ picture: null, avatar: null });
  });

  it.each([
    { __typename: "TweetTombstone", tombstone: {} },
    { __typename: "Tweet" },
    {},
    null,
    "text",
  ])("finds no post in %j", (value) => {
    expect(parseXPost(value)).toBeNull();
  });
});
