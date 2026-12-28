import { Link } from "@linkwarden/prisma/client";
import { prisma } from "@linkwarden/prisma";
import { createFile } from "@linkwarden/filesystem";
import { generatePreview } from "@linkwarden/lib/generatePreview";
import { safeFetch } from "@linkwarden/lib/safeFetch";
import { markOriginal, originalByStatus } from "./findOriginal";

const imageHandler = async ({ url, id }: Link, extension: string) => {
  const response = await safeFetch(url as string);
  const isPage = response.headers.get("content-type")?.includes("html");
  // A page in place of the file can be a login as well as a "not found"
  await markOriginal(
    id,
    response.ok && isPage ? "unknown" : originalByStatus(response.status)
  );

  // An error page is not the file, nor is a login page
  if (!response.ok || isPage)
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
