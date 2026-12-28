import type { Page, Response } from "playwright";
import { prisma } from "@linkwarden/prisma";
import { safeFetch } from "@linkwarden/lib/safeFetch";

/**
 * Whether what a link leads to is still there. "removed" only where the site
 * says so: a timeout, a limit, a login or an answer nobody knows is "unknown",
 * and leaves a link as it was marked before.
 */
export type Original = "there" | "removed" | "unknown";

const TIMEOUT_MS = 15_000;

/** What the status of a file, or of a page, says by itself. */
export const originalByStatus = (status: number): Original =>
  status === 404 || status === 410
    ? "removed"
    : status >= 200 && status < 300
      ? "there"
      : "unknown";

/**
 * Asks YouTube for a video. Its page answers 200 for a removed one as well, and
 * to a server often shows a cookie notice instead, so two other answers are
 * asked for: a removed or private video has no thumbnail and can't be embedded.
 * Either alone proves nothing, as a video can have embedding turned off.
 */
export async function findYoutubeOriginal(id: string): Promise<Original> {
  try {
    const thumbnail = await safeFetch(
      `https://i.ytimg.com/vi/${id}/hqdefault.jpg`,
      { method: "HEAD", timeout: TIMEOUT_MS }
    );
    if (thumbnail.ok) return "there";
    if (thumbnail.status !== 404) return "unknown";

    const video = encodeURIComponent(`https://www.youtube.com/watch?v=${id}`);
    const embed = await safeFetch(
      `https://www.youtube.com/oembed?format=json&url=${video}`,
      { timeout: TIMEOUT_MS }
    );
    return embed.status === 403 || embed.status === 404 ? "removed" : "unknown";
  } catch (error) {
    console.error("Couldn't ask YouTube for a video:", error);
    return "unknown";
  }
}

// Runs in the page, so it can't use anything from outside itself
function saysNotFound() {
  const text = (document.body?.innerText ?? "").trim();
  const headings = Array.from(document.querySelectorAll("h1, h2"))
    .map((heading) => (heading as HTMLElement).innerText)
    .join(" ");

  return (
    text.length < 300 ||
    /\b(404|410)\b|not found|no longer (available|exists)|(does not|doesn['’]t) exist|been (removed|deleted)|nicht (mehr )?(gefunden|verfügbar)|existiert nicht|introuvable|non trouvée|n['’]existe (pas|plus)|non trovata|no encontrada|não encontrada|niet gevonden|nie znaleziono|hittades inte|ikke fundet|ikke funnet|ei löyt/i.test(
      `${document.title} ${headings}`
    )
  );
}

/**
 * What an open page's answer says of it. Some sites send "not found" along with
 * pages that are there, as those that scripts fill in do, so the page has to
 * say so too.
 */
export async function findPageOriginal(
  page: Page,
  response: Response | null
): Promise<Original> {
  if (!response) return "unknown";

  const original = originalByStatus(response.status());
  if (original !== "removed" || response.status() === 410) return original;

  return (await page.evaluate(saysNotFound).catch(() => false))
    ? "removed"
    : "unknown";
}

/**
 * Marks a link whose original was removed, with when that was noticed first,
 * and takes the mark off one whose original is there after all.
 */
export async function markOriginal(linkId: number, original: Original) {
  if (original === "unknown") return;

  await prisma.link.updateMany({
    where: {
      id: linkId,
      originalRemovedAt: original === "removed" ? null : { not: null },
    },
    data: { originalRemovedAt: original === "removed" ? new Date() : null },
  });
}
