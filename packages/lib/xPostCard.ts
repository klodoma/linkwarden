import type { XPost } from "./xPost";

const escape = (text: string) =>
  text.replace(/[&<>"']/g, (character) => `&#${character.charCodeAt(0)};`);

/**
 * The preview of a post without a picture: its author and text, 1280 by 720.
 * Five lines of text end above the bottom right corner, where a card shows the
 * link's formats, and a short post is written larger. Well-formed as XML too,
 * which lets the prototype show it inside an SVG.
 */
export const xPostCard = ({ name, handle, text, avatar }: XPost) => {
  const short = Array.from(text).length <= 90;

  return `
<div xmlns="http://www.w3.org/1999/xhtml" style="box-sizing: border-box; width: 1280px; height: 720px; padding: 64px 72px; background: #17202a; color: #f7f9f9; font-family: 'Segoe UI', 'Noto Sans', 'DejaVu Sans', Arial, sans-serif, 'Noto Color Emoji'">
  <div style="display: flex; align-items: center; gap: 36px; height: 136px">
    ${
      avatar
        ? `<img src="${escape(
            avatar
          )}" alt="" width="136" height="136" style="border-radius: 50%; flex: none" />`
        : ""
    }
    <div style="min-width: 0">
      <div style="font-size: 60px; font-weight: 700; line-height: 1.2; white-space: nowrap; overflow: hidden; text-overflow: ellipsis">${escape(
        name
      )}</div>
      <div style="font-size: 44px; line-height: 1.3; color: #8b98a5">@${escape(
        handle
      )}</div>
    </div>
  </div>
  <div dir="auto" style="margin-top: 36px; font-size: ${
    short ? 72 : 52
  }px; line-height: 1.27; overflow-wrap: anywhere; display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: ${
    short ? 3 : 5
  }; overflow: hidden">${escape(text)}</div>
</div>`;
};
