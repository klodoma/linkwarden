import { Link } from "@linkwarden/prisma/client";
import { prisma } from "@linkwarden/prisma";
import { createFile } from "@linkwarden/filesystem";
import { safeFetch } from "@linkwarden/lib/safeFetch";

const pdfHandler = async ({ url, id }: Link) => {
  const response = await safeFetch(url as string);
  // An error page is not the file, nor is a login page
  if (!response.ok || response.headers.get("content-type")?.includes("html"))
    return console.log(
      `Error archiving as PDF: the answer (${response.status}) is not the file`
    );

  const buffer = await response.buffer();

  if (
    Buffer.byteLength(buffer) >
    1024 * 1024 * Number(process.env.PDF_MAX_BUFFER || 100)
  )
    return console.log("Error archiving as PDF: Buffer size exceeded");

  const linkExists = await prisma.link.findUnique({
    where: { id },
  });

  if (linkExists) {
    if (
      (await createFile({
        data: buffer,
        filePath: `archives/${linkExists.collectionId}/${id}.pdf`,
      })) === false
    )
      return;

    await prisma.link.update({
      where: { id },
      data: {
        pdf: `archives/${linkExists.collectionId}/${id}.pdf`,
      },
    });
  }
};

export default pdfHandler;
