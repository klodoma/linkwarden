import { describe, expect, it } from "vitest";
import { xPostCard } from "./xPostCard";

const post = {
  name: "Made Up",
  handle: "madeup",
  text: "Hello",
  picture: null,
  avatar: null,
};

describe("xPostCard", () => {
  it("shows the author and the text", () => {
    const card = xPostCard(post);

    expect(card).toContain("Made Up");
    expect(card).toContain("@madeup");
    expect(card).toContain("Hello");
    expect(card).not.toContain("<img");
  });

  it("lets nothing in a post become part of the page", () => {
    const card = xPostCard({
      ...post,
      name: `<script>alert(1)</script>`,
      text: `<img src=x onerror="alert(1)"> &amp;`,
      avatar: `x" onerror="alert(1)`,
    });

    expect(card).not.toContain("<script");
    expect(card).not.toContain("<img src=x");
    expect(card).not.toContain(`onerror="`);
    expect(card).toContain("&#38;amp;");
  });

  it("writes a short post larger than a long one", () => {
    expect(xPostCard(post)).toContain("font-size: 72px");
    expect(xPostCard({ ...post, text: "word ".repeat(40) })).toContain(
      "font-size: 52px"
    );
  });
});
