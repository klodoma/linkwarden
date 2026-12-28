import { Browser, Page, Response } from "playwright";
import { prisma } from "@linkwarden/prisma";
import sendToWayback from "./preservationScheme/sendToWayback";
import { AiTaggingMethod } from "@linkwarden/prisma/client";
import fetchHeaders from "./fetchHeaders";
import { isWebpageForMonolith } from "./isWebpageForMonolith";
import {
  createFolder,
  readFile,
  removeFile,
  removeFiles,
} from "@linkwarden/filesystem";
import handleMonolith from "./preservationScheme/handleMonolith";
import handleReadability, {
  savePostText,
} from "./preservationScheme/handleReadability";
import handleArchivePreview from "./preservationScheme/handleArchivePreview";
import saveDirectPreview, {
  readXPost,
} from "./preservationScheme/directPreview";
import handleScreenshotAndPdf, {
  autoScroll,
} from "./preservationScheme/handleScreenshotAndPdf";
import keepDisplayedImages from "./preservationScheme/keepDisplayedImages";
import clearCookieBanners from "./preservationScheme/clearCookieBanners";
import {
  getAdBlocker,
  hideAds,
  removeAdElements,
} from "./preservationScheme/hideAds";
import imageHandler from "./preservationScheme/imageHandler";
import pdfHandler from "./preservationScheme/pdfHandler";
import { LinkWithCollectionOwnerAndTags } from "@linkwarden/types/global";
import { isArchivalTag } from "@linkwarden/lib/isArchivalTag";
import { shortenText } from "@linkwarden/lib/shortenText";
import { ArchivalSettings } from "@linkwarden/types/global";
import { getDefaultContextOptions } from "./browser";
import {
  assertUrlIsSafeForServerSideFetch,
  UnsafeUrlError,
} from "@linkwarden/lib/ssrf";
import protectPageRequests from "./protectPageRequests";
import { pageCopyShowsNothing } from "@linkwarden/lib/pageCopies";
import { getXPostId } from "@linkwarden/lib/xPost";

const BROWSER_TIMEOUT = Number(process.env.BROWSER_TIMEOUT) || 5;

// A link whose formats are all settled but for its preview, as the action that
// makes thumbnails again leaves it. Its saved copies aren't touched.
const needsOnlyPreview = (link: LinkWithCollectionOwnerAndTags) =>
  Boolean(
    !link.preview && link.readable && link.image && link.monolith && link.pdf
  );

export default async function archiveHandler(
  link: LinkWithCollectionOwnerAndTags,
  browser: Browser | null
) {
  const user = link.collection?.owner;
  const previewOnly = needsOnlyPreview(link);

  let skipPreservation =
    (process.env.DISABLE_BROWSER || process.env.DISABLE_PRESERVATION) ===
    "true";

  let isUnsafeUrl = false;

  if (!skipPreservation && link.url) {
    try {
      await assertUrlIsSafeForServerSideFetch(link.url);
    } catch (error) {
      if (error instanceof UnsafeUrlError) {
        skipPreservation = true;
        isUnsafeUrl = true;
      } else {
        throw error;
      }
    }
  }

  if (
    skipPreservation ||
    !browser ||
    (!link.url?.startsWith("http://") && !link.url?.startsWith("https://"))
  ) {
    // A video's thumbnail takes no browser, only leave to fetch things
    const previewSaved =
      !link.preview &&
      !isUnsafeUrl &&
      process.env.DISABLE_PRESERVATION !== "true" &&
      (await saveDirectPreview(link));

    if (previewOnly) {
      await finishPreviewOnly(link);
      return;
    }

    await prisma.link.update({
      where: { id: link.id },
      data: {
        lastPreserved: new Date().toISOString(),
        readable: "unavailable",
        image: "unavailable",
        monolith: "unavailable",
        pdf: "unavailable",
        preview: previewSaved ? undefined : "unavailable",
        indexVersion: null,
      },
    });
    return;
  }

  // Cookie banners are cleared and ads hidden if the owner wants that, except
  // on a page the user uploaded (see below). The ad lists are downloaded the
  // first time they're needed, which doesn't count against the browser's time.
  const hideCookieBannersAndAds = user?.hideCookieBannersAndAds ?? true;
  const adBlocker = hideCookieBannersAndAds ? await getAdBlocker() : null;

  const abortController = new AbortController();
  let timeoutId: NodeJS.Timeout | undefined;

  const timeoutPromise = new Promise((_, reject) => {
    timeoutId = setTimeout(() => {
      abortController.abort();
      reject(
        new Error(
          `Browser has been open for more than ${BROWSER_TIMEOUT} minutes.`
        )
      );
    }, BROWSER_TIMEOUT * 60000);
  });

  const contextOptions = getDefaultContextOptions();
  const context = await browser.newContext(contextOptions);
  await protectPageRequests(context);
  const page = await context.newPage();
  // Ads are hidden as frames load, so from before the page opens, unless an
  // uploaded copy may be shown instead
  const mayShowUpload =
    !previewOnly && Boolean(link.monolith?.endsWith(".html"));
  if (adBlocker && !mayShowUpload) hideAds(page, adBlocker);

  createFolder({ filePath: `archives/preview/${link.collectionId}` });
  createFolder({ filePath: `archives/${link.collectionId}` });

  const archivalTags = link.tags.filter(isArchivalTag);
  const archivalSettings: ArchivalSettings =
    archivalTags.length > 0
      ? {
          archiveAsScreenshot: archivalTags.some(
            (tag) => tag.archiveAsScreenshot
          ),
          archiveAsMonolith: archivalTags.some((tag) => tag.archiveAsMonolith),
          archiveAsPDF: archivalTags.some((tag) => tag.archiveAsPDF),
          archiveAsReadable: archivalTags.some((tag) => tag.archiveAsReadable),
          archiveAsWaybackMachine: archivalTags.some(
            (tag) => tag.archiveAsWaybackMachine
          ),
          aiTag: archivalTags.some((tag) => tag.aiTag),
        }
      : {
          archiveAsScreenshot: user.archiveAsScreenshot,
          archiveAsMonolith: user.archiveAsMonolith,
          archiveAsPDF: user.archiveAsPDF,
          archiveAsReadable: user.archiveAsReadable,
          archiveAsWaybackMachine: user.archiveAsWaybackMachine,
          aiTag: user.aiTaggingMethod !== AiTaggingMethod.DISABLED,
        };

  // A tag's rules are the user's word on its links. A copy the user sent shows
  // what they saw, so what's made from it is kept too.
  if (
    pageCopyShowsNothing(link.url) &&
    archivalTags.length === 0 &&
    !user.archiveVideosAndPosts &&
    !mayShowUpload
  ) {
    archivalSettings.archiveAsScreenshot = false;
    archivalSettings.archiveAsPDF = false;
    archivalSettings.archiveAsMonolith = false;
  }

  // The page as it is now, never the saved copy of it, which can be of the same
  // notice the old preview shows
  const makePreviewFromPage = async () => {
    const response = await page.goto(link.url!, {
      waitUntil: "domcontentloaded",
    });
    await waitForPageToSettle(page);

    if (hideCookieBannersAndAds && (await clearCookieBanners(page)))
      await waitForPageToSettle(page);
    if (adBlocker) await removeAdElements(page, adBlocker);

    await handleArchivePreview(link, page, { failed: isError(response) });
  };

  try {
    await Promise.race([
      (async () => {
        // Before the page is opened, so neither depends on that working
        const needsText =
          !previewOnly &&
          !mayShowUpload &&
          archivalSettings.archiveAsReadable &&
          !link.readable;
        const post =
          !link.preview || needsText
            ? await readXPost(link.url, context)
            : null;
        const previewSaved =
          !link.preview && (await saveDirectPreview(link, context, post));

        if (previewOnly) {
          if (!previewSaved) await makePreviewFromPage();
          return;
        }

        const { linkType, imageExtension } = await determineLinkType(
          link.id,
          link.url
        );

        // send to archive.org
        if (archivalSettings.archiveAsWaybackMachine && link.url) {
          sendToWayback(link.url);
        }

        const isPost = getXPostId(link.url) !== null && !mayShowUpload;

        if (isPost && post?.text) {
          await prisma.link.update({
            where: { id: link.id },
            data: { metaDescription: shortenText(post.text, 500) },
          });
          if (needsText) await savePostText(post, link);
        }

        // Without an account a post's page has nothing else to save
        if (
          isPost &&
          !archivalSettings.archiveAsScreenshot &&
          !archivalSettings.archiveAsPDF
        )
          return;

        if (linkType === "image" && !link.image) {
          await imageHandler(link, imageExtension);
          return;
        } else if (linkType === "pdf" && !link.pdf) {
          await pdfHandler(link);
          return;
        } else if (link.url) {
          const response = await page.goto(link.url, {
            waitUntil: "domcontentloaded",
          });

          let showingUpload = false;

          // Handle Monolith being sent in beforehand while making sure other values line up
          if (link.monolith?.endsWith(".html")) {
            // Use Monolith content instead of page
            const file = await readFile(link.monolith);

            if (file.contentType == "text/html") {
              showingUpload = true;
              const fileContent = file.file;

              if (typeof fileContent === "string") {
                await page.setContent(fileContent, {
                  waitUntil: "domcontentloaded",
                });
              } else {
                await page.setContent(fileContent.toString("utf-8"), {
                  waitUntil: "domcontentloaded",
                });
              }
            }
          }

          const cleanUp = hideCookieBannersAndAds && !showingUpload;

          // The uploaded copy couldn't be read, so the live page is used
          if (cleanUp && adBlocker && mayShowUpload) hideAds(page, adBlocker);

          // Before each capture, since pages keep adding ads as they load and
          // scroll
          const removeAds = async () => {
            if (cleanUp && adBlocker) await removeAdElements(page, adBlocker);
          };

          await waitForPageToSettle(page);

          if (cleanUp && (await clearCookieBanners(page))) {
            await waitForPageToSettle(page);
          }

          const metaDescription = await page.evaluate(() => {
            const description = document.querySelector(
              'meta[name="description"]'
            );
            return description?.getAttribute("content") ?? undefined;
          });

          if (!isPost)
            await prisma.link.update({
              where: { id: link.id },
              data: {
                metaDescription: shortenText(metaDescription?.trim(), 500),
              },
            });

          await removeAds();
          const content = await page.content();

          // Preview
          if (!link.preview && !previewSaved)
            await handleArchivePreview(link, page, {
              failed: isError(response),
              uploaded: showingUpload,
            }).catch((err) => console.error(err));

          // Readability
          if (archivalSettings.archiveAsReadable && !link.readable && !isPost)
            await handleReadability(content, link);

          const archiveScreenshotOrPdf =
            (archivalSettings.archiveAsScreenshot && !link.image) ||
            (archivalSettings.archiveAsPDF && !link.pdf);
          const archiveMonolith =
            archivalSettings.archiveAsMonolith &&
            !link.monolith &&
            link.url &&
            isWebpageForMonolith(link.url);

          // Images and sections that only load once scrolled to
          if (archiveScreenshotOrPdf || archiveMonolith) {
            await scrollThroughPage(page);
          }

          // Screenshot/PDF
          if (archiveScreenshotOrPdf) {
            await removeAds();
            await handleScreenshotAndPdf(link, page, archivalSettings);
          }

          // Monolith
          if (archiveMonolith) {
            await page.evaluate(keepDisplayedImages).catch((err) => {
              console.error(err);
            });

            await removeAds();

            await page
              .content()
              .then((html) =>
                handleMonolith(link, html, abortController.signal)
              )
              .catch((err) => {
                console.error(err);
              });
          }
        }
      })(),
      timeoutPromise,
    ]);
  } catch (err) {
    console.log("Failed Link:", link.url);
    console.log("Reason:", err);
    throw err;
  } finally {
    if (timeoutId !== undefined) {
      clearTimeout(timeoutId);
    }

    const finalLink = await prisma.link.findUnique({
      where: { id: link.id },
    });

    if (previewOnly) {
      await finishPreviewOnly(link);
    } else if (finalLink) {
      await prisma.link.update({
        where: { id: link.id },
        data: {
          lastPreserved: new Date().toISOString(),
          readable: !finalLink.readable ? "unavailable" : undefined,
          image: !finalLink.image ? "unavailable" : undefined,
          monolith: !finalLink.monolith ? "unavailable" : undefined,
          pdf: !finalLink.pdf ? "unavailable" : undefined,
          preview: !finalLink.preview ? "unavailable" : undefined,
          indexVersion: null,
        },
      });
    } else {
      await removeFiles(link.id, link.collectionId);
    }

    await context?.close().catch(() => {});
  }
}

const isError = (response: Response | null) =>
  Boolean(response && response.status() >= 400);

// Marks a link done whose preview alone was made again, whether that worked or
// not. Without a new one the card shows the site's colour and icon, and the old
// picture is deleted.
async function finishPreviewOnly(link: LinkWithCollectionOwnerAndTags) {
  const finalLink = await prisma.link.findUnique({ where: { id: link.id } });

  if (!finalLink) {
    await removeFiles(link.id, link.collectionId);
    return;
  }

  await prisma.link.update({
    where: { id: link.id },
    data: {
      lastPreserved: new Date().toISOString(),
      preview: finalLink.preview ? undefined : "unavailable",
    },
  });

  if (!finalLink.preview?.startsWith("archives/"))
    await removeFile({
      filePath: `archives/preview/${finalLink.collectionId}/${link.id}.jpeg`,
    });
}

// The HTML at domcontentloaded is often a shell that scripts fill in later, so
// wait (a bounded time) for the page to finish loading and go quiet
async function waitForPageToSettle(page: Page) {
  await page.waitForLoadState("load", { timeout: 10_000 }).catch(() => {});
  await page
    .waitForLoadState("networkidle", { timeout: 5_000 })
    .catch(() => {});
}

// A page that navigates while it's scrolled (a consent tool reloading it once
// its banner is answered, or a refresh tag) stops the scroll. The new page is
// waited for and scrolled once more, rather than failing every format.
async function scrollThroughPage(page: Page) {
  const timeout = Number(process.env.AUTOSCROLL_TIMEOUT) || 30;

  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      await page.evaluate(autoScroll, timeout);
      return;
    } catch {
      await waitForPageToSettle(page);
    }
  }
}

// Determine the type of the link based on its content-type header.
async function determineLinkType(
  linkId: number,
  url?: string | null
): Promise<{
  linkType: "url" | "pdf" | "image";
  imageExtension: "png" | "jpeg";
}> {
  let linkType: "url" | "pdf" | "image" = "url";
  let imageExtension: "png" | "jpeg" = "png";

  if (!url) return { linkType: "url", imageExtension };

  const headers = await fetchHeaders(url);
  const contentType = headers?.get("content-type");

  if (contentType?.includes("application/pdf")) {
    linkType = "pdf";
  } else if (contentType?.startsWith("image")) {
    linkType = "image";
    if (contentType.includes("image/jpeg")) imageExtension = "jpeg";
    else if (contentType.includes("image/png")) imageExtension = "png";
  }

  await prisma.link.update({
    where: { id: linkId },
    data: { type: linkType },
  });

  return { linkType, imageExtension };
}
