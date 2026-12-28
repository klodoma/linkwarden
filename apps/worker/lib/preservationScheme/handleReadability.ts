import { Readability } from "@mozilla/readability";
import { JSDOM, VirtualConsole } from "jsdom";
import DOMPurify from "dompurify";
import { prisma } from "@linkwarden/prisma";
import { createFile } from "@linkwarden/filesystem";
import { Link } from "@linkwarden/prisma/client";
import { shortenText } from "@linkwarden/lib/shortenText";
import { XPost } from "@linkwarden/lib/xPost";

const handleReadability = async (
  content: string,
  link: Link,
  keepContent?: boolean
) => {
  const window = new JSDOM("").window;
  const purify = DOMPurify(window);
  const cleanedUpContent = purify.sanitize(content);
  const dom = new JSDOM(cleanedUpContent, {
    url: link.url || "",
    virtualConsole: new VirtualConsole(),
  });

  const article = new Readability(dom.window.document).parse();
  if (article && keepContent) article.content = cleanedUpContent;

  await saveReadable(article, link);
};

/** Saves the text of a post on X, which its page doesn't show. */
export const savePostText = async (post: XPost, link: Link) => {
  const author = `${post.name} (@${post.handle})`;
  const escape = (text: string) =>
    text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

  await saveReadable(
    {
      title: author,
      byline: author,
      siteName: "X",
      excerpt: shortenText(post.text, 500),
      content: `<p>${escape(author)}</p><p>${escape(post.text).replace(
        /\n/g,
        "<br>"
      )}</p>`,
      textContent: `${author}\n${post.text}`,
      length: post.text.length,
    },
    link
  );
};

const saveReadable = async (
  article: Partial<NonNullable<ReturnType<Readability["parse"]>>> | null,
  link: Link
) => {
  const TEXT_CONTENT_LIMIT = Number(process.env.TEXT_CONTENT_LIMIT);

  const articleText = shortenText(
    article?.textContent
      ?.replace(/ +(?= )/g, "") // strip out multiple spaces
      .replace(/(\r\n|\n|\r)/gm, " "), // strip out line breaks
    TEXT_CONTENT_LIMIT || Infinity // limit characters if TEXT_CONTENT_LIMIT is defined
  );

  if (articleText && articleText !== "") {
    const collectionId = (
      await prisma.link.findUnique({
        where: { id: link.id },
        select: { collectionId: true },
      })
    )?.collectionId;

    const data = JSON.stringify(article);

    if (
      Buffer.byteLength(data, "utf8") >
      1024 * 1024 * Number(process.env.READABILITY_MAX_BUFFER || 100)
    )
      return console.error(
        "Error archiving as Readability: Buffer size exceeded"
      );

    if (
      (await createFile({
        data,
        filePath: `archives/${collectionId}/${link.id}_readability.json`,
      })) === false
    )
      return;

    await prisma.link.update({
      where: { id: link.id },
      data: {
        readable: `archives/${collectionId}/${link.id}_readability.json`,
        textContent: articleText,
      },
    });
  }
};

export default handleReadability;
