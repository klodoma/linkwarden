import { Link } from "@linkwarden/prisma/client";
import { prisma } from "@linkwarden/prisma";
import { createFile } from "@linkwarden/filesystem";
import { generatePreview } from "@linkwarden/lib/generatePreview";
import { safeFetch } from "@linkwarden/lib/safeFetch";

const imageHandler = async ({ url, id }: Link, extension: string) => {
  const response = await safeFetch(url as string);
  // An error page is not the file, nor is a login page
  if (!response.ok || response.headers.get("content-type")?.includes("html"))
    return console.log(
      `Error archiving as Screenshot: the answer (${response.status}) is not the file`
    );

  const buffer = await response.buffer();

  if (
    Buffer.byteLength(buffer) >
    1024 * 1024 * Number(process.env.SCREENSHOT_MAX_BUFFER || 100)
  )
    return console.log("Error archiving as Screenshot: Buffer size exceeded");

  const linkExists = await prisma.link.findUnique({
    where: { id },
  });

  if (linkExists) {
    await generatePreview(buffer, linkExists.collectionId, id);

    if (
      (await createFile({
        data: buffer,
        filePath: `archives/${linkExists.collectionId}/${id}.${extension}`,
      })) === false
    )
      return;

    await prisma.link.update({
      where: { id },
      data: {
        image: `archives/${linkExists.collectionId}/${id}.${extension}`,
      },
    });
  }
};

export default imageHandler;
