import type { NextApiRequest, NextApiResponse } from "next";
// Not "./server": the build puts this file in a route's place, and looks for
// relative imports in that route's folder
import { NOT_IN_PROTOTYPE } from "@/proto/server";
import { COPY_TEXT } from "@/proto/offline";
import { POST_LINK_ID } from "@/proto/world";
import { xPostCard } from "@linkwarden/lib/xPostCard";

// A made-up preview picture, different for each link
const picture = (id: number) => {
  const hue = (id * 67) % 360;
  const x = 250 + ((id * 173) % 800);

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1280 720">
<rect width="1280" height="720" fill="hsl(${hue} 45% 78%)"/>
<circle cx="${x}" cy="230" r="110" fill="hsl(${hue} 60% 92%)"/>
<path d="M0 560 320 330 620 540 900 280 1280 580V720H0Z" fill="hsl(${hue} 40% 52%)"/>
<path d="M0 640 420 480 820 650 1280 500V720H0Z" fill="hsl(${hue} 42% 38%)"/>
</svg>`;
};

// The preview the worker makes for a post on X that has no picture
const post =
  () => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1280 720">
<foreignObject width="1280" height="720">${xPostCard({
    name: "Wren Alder",
    handle: "wren.alder",
    text: "Moved the tomatoes to the south wall last spring. Twice the harvest, half the watering, and the neighbours now talk to me again. Next year the beans go there too, if I can find a frame tall enough.",
    picture: null,
    avatar: `data:image/svg+xml,${encodeURIComponent(
      `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"><path fill="#7aa874" d="M0 0h10v10H0z"/><circle cx="5" cy="4" r="2" fill="#fff3e0"/><path fill="#33573a" d="M1 10a4 4 0 0 1 8 0z"/></svg>`
    )}`,
  })}</foreignObject>
</svg>`;

// The made-up copy of a page, as the saved web page
const savedPage = (id: number) => `<!doctype html>
<html lang="en"><meta charset="utf-8"><title>A saved page</title>
<meta name="viewport" content="width=device-width">
<style>body{font:18px/1.6 Georgia,serif;max-width:42rem;margin:0 auto;padding:2rem 1.25rem;color:#222;background:#fff}svg{width:100%;height:auto;border-radius:.5rem}</style>
<h1>A saved page</h1>${picture(id)}${COPY_TEXT.map((p) => `<p>${p}</p>`).join(
  ""
)}</html>`;

// And of a file: a PDF of one empty page
const savedPdf = () => {
  const objects = [
    "<</Type/Catalog/Pages 2 0 R>>",
    "<</Type/Pages/Kids[3 0 R]/Count 1>>",
    "<</Type/Page/Parent 2 0 R/MediaBox[0 0 595 842]/Contents 4 0 R/Resources<</Font<</F 5 0 R>>>>>>",
    "<</Length 53>>stream\nBT /F 28 Tf 72 740 Td (A saved file, made up.) Tj ET \nendstream",
    "<</Type/Font/Subtype/Type1/BaseFont/Helvetica>>",
  ];
  return `%PDF-1.4\n${objects
    .map((object, i) => `${i + 1} 0 obj${object}endobj\n`)
    .join("")}trailer<</Size 6/Root 1 0 R>>\n%%EOF`;
};

// Stands in for every API route of the prototype's server. The browser's fetch
// never gets here (see install.ts); pictures do, because the page loads them
// with <img>.
export default function apiStub(req: NextApiRequest, res: NextApiResponse) {
  const url = new URL(req.url ?? "/", "http://prototype");
  const archive = /^\/api\/v1\/archives\/(\d+)$/.exec(url.pathname);

  if (archive && url.searchParams.get("preview") === "true")
    return res
      .status(200)
      .setHeader("Content-Type", "image/svg+xml")
      .send(
        Number(archive[1]) === POST_LINK_ID
          ? post()
          : picture(Number(archive[1]))
      );

  // The viewer of a saved copy loads these in a frame or an image
  if (archive) {
    const id = Number(archive[1]);
    const [type, copy] =
      {
        "0": ["image/svg+xml", picture(id)],
        "1": ["image/svg+xml", picture(id)],
        "2": ["application/pdf", savedPdf()],
        "4": ["text/html; charset=utf-8", savedPage(id)],
      }[url.searchParams.get("format") ?? ""] ?? [];
    if (type) return res.status(200).setHeader("Content-Type", type).send(copy);
  }

  // What the real route answers for a site without an icon
  if (url.pathname === "/api/v1/getFavicon") return res.status(204).end();

  return res.status(501).json({ response: NOT_IN_PROTOTYPE });
}
