import type { Page } from "playwright";

// Tells a page that stands in front of the one a link is to (a cookie notice, a
// captcha, a login) from the page itself, so it isn't kept as its preview.

const WALL_HOST =
  /^(consent|accounts?|login|signin|auth|sso|idp|captcha|challenge)\./i;
const WALL_PATH =
  /\/(log-?in|sign-?in|sign_in|authwall|consent|cookie-?wall|captcha|challenges?|checkpoint|sorry|verify-?human)(\/|\.|$)/i;

const isWallAddress = (url: URL) =>
  WALL_HOST.test(url.hostname) || WALL_PATH.test(url.pathname);

/** Whether a link to one address ended up on a consent, login or captcha page. */
export function leadsToWall(askedFor: string, endedAt: string) {
  try {
    const asked = new URL(askedFor);
    const ended = new URL(endedAt);

    // A link to such a page is a link to that page
    return !isWallAddress(asked) && isWallAddress(ended);
  } catch {
    return false;
  }
}

/** Whether a link to a page further in ended up on the site's first page. */
export function leadsToHomePage(askedFor: string, endedAt: string) {
  try {
    const asked = new URL(askedFor);
    const ended = new URL(endedAt);

    return (
      asked.pathname !== "/" &&
      ended.pathname === "/" &&
      // A site can show its pages by these, as /?p=12 or /#/page
      !ended.search &&
      !ended.hash
    );
  } catch {
    return false;
  }
}

export type Wall = "captcha" | "login" | "cookies";

// Runs in the page, through page.evaluate, so it can't use anything from
// outside itself, nor name a function of its own (see keepDisplayedImages)
function findWallInPage(): Wall | null {
  // An uploaded page can be without a body
  if (!document.body) return null;

  const cookies =
    /cookie|consent|gdpr|dsgvo|rgpd|einwilligung|datenschutzeinstellung/i;
  const answers =
    /accept|agree|allow|got it|reject|decline|necessary only|akzeptier|zustimm|einverstanden|annehmen|erlauben|ablehnen|accepter|autoriser|refuser|accett|rifiut|acept|rechaz|aceit|akkoord|accepteren|weiger|godk[aä]n|acceptera|hyväksy|akceptuj|zgadzam/i;
  const viewport = window.innerWidth * window.innerHeight;

  // Cloudflare's, whatever its language, and other services' full-page ones
  if (
    "_cf_chl_opt" in window ||
    document.querySelector(
      '#challenge-form, #px-captcha, form#captcha-form, iframe[src*="captcha-delivery.com"]'
    ) ||
    /^(just a moment|attention required|are you a robot|robot check|security check|human verification|verify(ing)? you are human|pardon our interruption)/i.test(
      document.title.trim()
    )
  )
    return "captcha";

  // Consent tools often sit in shadow trees, so those are looked through too
  const elements: Element[] = [];
  const roots: (Document | ShadowRoot)[] = [document];
  while (roots.length && elements.length < 20_000) {
    for (const element of Array.from(roots.pop()!.querySelectorAll("*"))) {
      elements.push(element);
      if (element.shadowRoot) roots.push(element.shadowRoot);
    }
  }

  const pageText = document.body.innerText.trim();

  for (const element of elements) {
    const box = element.getBoundingClientRect();
    const width =
      Math.min(box.right, window.innerWidth) - Math.max(box.left, 0);
    const height =
      Math.min(box.bottom, window.innerHeight) - Math.max(box.top, 0);
    if (width <= 0 || height <= 0) continue;

    // A page that is little more than a password box
    if (
      element instanceof HTMLInputElement &&
      element.type === "password" &&
      pageText.length < 600 &&
      element.checkVisibility({
        opacityProperty: true,
        visibilityProperty: true,
      })
    )
      return "login";

    // Too small to be more than a "cookie settings" button
    if ((width * height) / viewport < 0.03) continue;

    const { position } = getComputedStyle(element);
    const isOverlay =
      position === "fixed" ||
      position === "sticky" ||
      element.matches('dialog[open], [role="dialog"], [aria-modal="true"]');

    if (
      !(isOverlay || element.tagName === "IFRAME") ||
      !element.checkVisibility({
        opacityProperty: true,
        visibilityProperty: true,
      })
    )
      continue;

    if (element.tagName === "IFRAME") {
      // What a frame shows can't be read, but consent tools name theirs
      if (
        /consent|cookie|sp_message|cmp/i.test(
          `${element.id} ${element.getAttribute(
            "title"
          )} ${element.getAttribute("name")}`
        )
      )
        return "cookies";
      continue;
    }

    // What a shadow tree holds isn't part of the element it hangs on
    const parts = [element, ...Array.from(element.shadowRoot?.children ?? [])];
    const text = parts
      .map((part) => (part as HTMLElement).innerText ?? "")
      .join(" ");

    // A header with a menu of cookie recipes has no button to accept them, and
    // an app's own fixed frame has a whole page of text
    if (
      text.length < 6_000 &&
      cookies.test(text) &&
      parts.some((part) =>
        Array.from(part.querySelectorAll('button, [role="button"], a, input'))
          .concat(part)
          .some(
            (button) =>
              button.matches('button, [role="button"], a, input') &&
              answers.test(
                (button as HTMLElement).innerText ||
                  (button as HTMLInputElement).value ||
                  ""
              )
          )
      )
    )
      return "cookies";
  }

  // The notice is the page
  if (
    pageText.length < 1_500 &&
    cookies.test(pageText) &&
    Array.from(
      document.querySelectorAll(
        'button, [role="button"], input[type="submit"], input[type="button"]'
      )
    ).some((button) =>
      answers.test(
        (button as HTMLElement).innerText || (button as HTMLInputElement).value
      )
    )
  )
    return "cookies";

  return null;
}

/** What stands in front of the page's content, if anything does. */
export default async function findWall(
  page: Page,
  askedFor: string | null
): Promise<Wall | "address" | null> {
  if (askedFor && leadsToWall(askedFor, page.url())) return "address";
  return page.evaluate(findWallInPage);
}
