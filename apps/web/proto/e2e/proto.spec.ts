import { expect, Page, test as base } from "@playwright/test";

// Every test also fails if the page asks an API route for anything but a
// made-up picture, asks another site, or throws
const test = base.extend<{ page: Page }>({
  page: async ({ page, baseURL }, use) => {
    const asked: string[] = [];
    const errors: string[] = [];

    page.on("request", (request) => {
      const url = new URL(request.url());
      if (!url.protocol.startsWith("http")) return;

      const picture =
        /^\/api\/v1\/(archives\/\d+|getFavicon)$/.test(url.pathname) &&
        request.resourceType() === "image";
      if (
        url.origin !== new URL(baseURL!).origin ||
        (url.pathname.startsWith("/api/") && !picture)
      )
        asked.push(`${request.method()} ${url}`);
    });
    page.on("pageerror", (error) => errors.push(error.message));

    await use(page);

    expect(asked, "requests that left the prototype").toEqual([]);
    expect(errors, "errors on the page").toEqual([]);
  },
});

const menu = (page: Page) => page.locator("#sidebar");

test("/proto opens the app without signing in", async ({ page }) => {
  await page.goto("/proto");

  await expect(page).toHaveURL(/\/dashboard$/);
  await expect(menu(page).getByText("Garden")).toBeVisible();
  await expect(
    page.getByText("Tomato soup in twenty minutes").first()
  ).toBeVisible();
});

test("the menu says this is the prototype", async ({ page }) => {
  await page.goto("/dashboard");

  const release = menu(page).getByTestId("release-info");
  await expect(release).toContainText("prototype · ");
  await expect(release).toContainText(/Linkwarden v\d/);
});

test("the bar switches scenes and the tab keeps the last one", async ({
  page,
}) => {
  await page.goto("/proto/links?scene=normal");
  await page
    .getByTestId("proto-bar")
    .getByRole("link", { name: "Empty" })
    .click();
  await expect(page.getByText("You have no collections")).toBeVisible();

  await menu(page).getByText("Pinned").click();
  await expect(page).toHaveURL(/\/links\/pinned$/);
  await expect(
    page.getByTestId("proto-bar").getByRole("link", { name: "Empty" })
  ).toHaveAttribute("aria-current", "true");
});

const PAGES = [
  "dashboard",
  "links",
  "links/pinned",
  "collections",
  "collections/1",
  "tags",
  "search?q=a",
  "settings/preference",
];

for (const scene of ["normal", "empty", "loading", "error", "long"])
  test(`the ${scene} scene renders on every main page`, async ({ page }) => {
    for (const path of PAGES) {
      const url = new URL(path, "http://proto");
      url.searchParams.set("scene", scene);
      await page.goto(url.pathname + url.search);

      await expect(menu(page), path).toBeVisible();
    }
  });

test("the empty, loading, error and long scenes look the part", async ({
  page,
}) => {
  await page.goto("/links?scene=empty");
  await expect(page.getByText("You have no collections")).toBeVisible();

  await page.goto("/links?scene=loading");
  await expect(page.locator(".skeleton").first()).toBeVisible();

  for (const path of ["dashboard", "links", "collections", "tags"]) {
    await page.goto(`/${path}?scene=error`);
    await expect(page.getByText("Couldn't Load This")).toBeVisible();
    await expect(menu(page).getByText("Couldn't load.")).toHaveCount(2);
    await expect(page.getByText(/You have no|Haven't Created/)).toHaveCount(0);
  }

  await page.goto("/collections?scene=long");
  await expect(
    page.getByText(/^Research notes for the community garden/).first()
  ).toBeVisible();
});

test("a dialog's write shows, and a reload forgets it", async ({ page }) => {
  await page.goto("/proto/collections?scene=normal");
  await page.getByRole("button", { name: "New Collection" }).first().click();
  await page.getByPlaceholder(/Example Collection/).fill("Made in a test");
  await page.getByRole("button", { name: /create collection/i }).click();
  await expect(menu(page).getByText("Made in a test")).toBeVisible();

  await page.reload();
  await expect(menu(page).getByText("Garden")).toBeVisible();
  await expect(page.getByText("Made in a test")).toHaveCount(0);
});

test("the bar switches the theme", async ({ page }) => {
  await page.goto("/proto?scene=normal");
  const html = page.locator("html");
  await expect(html).toHaveAttribute("data-theme", "light");

  await page.getByRole("button", { name: "Dark" }).click();
  await expect(html).toHaveAttribute("data-theme", "dark");

  await page.reload();
  await expect(html).toHaveAttribute("data-theme", "dark");
});

// The page inside the size switch's frame
const device = (page: Page) => page.frameLocator("proto-sizes iframe");
const deviceWidth = (page: Page) =>
  device(page)
    .locator("html")
    .evaluate(() => window.innerWidth);

test("an address opens on its size, with one bar", async ({ page }) => {
  await page.goto("/proto/links/pinned?scene=normal&size=phone");

  await expect(
    device(page).getByText("Tomato soup in twenty minutes").first()
  ).toBeVisible();
  expect(await deviceWidth(page)).toBe(390);
  await expect(page.getByRole("button", { name: "Phone" })).toHaveAttribute(
    "aria-pressed",
    "true"
  );
  await expect(page.getByTestId("proto-bar")).toHaveCount(1);
  await expect(device(page).getByTestId("proto-bar")).toHaveCount(0);
  await expect(device(page).locator("proto-sizes")).toHaveCount(0);
  await expect(page).toHaveURL(/\/links\/pinned\?size=phone$/);
});

test("the size changes, and the scene and the page stay", async ({ page }) => {
  await page.goto("/proto/links?scene=empty");
  const button = (name: string | RegExp) =>
    page.getByTestId("proto-bar").getByRole("button", { name });

  await button("Tablet").click();
  await expect(page).toHaveURL(/\/links\?size=tablet$/);
  await expect(
    device(page).getByText("You Haven't Created Any Links Yet")
  ).toBeVisible();
  expect(await deviceWidth(page)).toBe(820);

  // A page opened inside the frame is the page of the address too
  await device(page).locator('#sidebar a[href="/links/pinned"]').click();
  await expect(page).toHaveURL(/\/links\/pinned\?size=tablet$/);

  await button(/on its side/).click();
  await expect(page).toHaveURL(/size=tablet&landscape=1$/);
  await expect.poll(() => deviceWidth(page)).toBe(1180);

  // Another scene opens the same page at the same size
  await page
    .getByTestId("proto-bar")
    .getByRole("link", { name: "Normal" })
    .click();
  await expect(page).toHaveURL(/\/links\/pinned\?size=tablet&landscape=1$/);
  await expect(
    device(page).getByText("Tomato soup in twenty minutes").first()
  ).toBeVisible();

  await button("Desktop").click();
  await expect(page).toHaveURL(/\/links\/pinned$/);
  await expect(page.locator("proto-sizes iframe")).toHaveCount(0);
  await expect(
    page.getByText("Tomato soup in twenty minutes").first()
  ).toBeVisible();
});

test("an edge is dragged to another size, and Reset undoes it", async ({
  page,
}) => {
  await page.goto("/proto/links?scene=normal&size=phone");
  await expect.poll(() => deviceWidth(page)).toBe(390);

  const grip = (await page.locator("proto-sizes .grip.x").boundingBox())!;
  const y = grip.y + grip.height / 2;
  await page.mouse.move(grip.x + 6, y);
  await page.mouse.down();
  await page.mouse.move(grip.x + 56, y, { steps: 5 });
  await page.mouse.up();
  await expect(page).toHaveURL(/size=phone&w=\d+&h=844$/);
  await expect.poll(() => deviceWidth(page)).toBeGreaterThan(450);

  await page.getByRole("button", { name: "Reset" }).click();
  await expect(page).toHaveURL(/\?size=phone$/);
  await expect.poll(() => deviceWidth(page)).toBe(390);
});

test("the bar and the frame share the theme", async ({ page }) => {
  await page.goto("/proto/links?scene=normal&size=phone");
  const html = device(page).locator("html");
  await expect(html).toHaveAttribute("data-theme", "light");

  await page.getByRole("button", { name: "Dark" }).click();
  await expect(html).toHaveAttribute("data-theme", "dark");

  // And the app's own menu, inside the frame, switches the bar
  await device(page)
    .locator("#sidebar button[aria-haspopup=menu]")
    .last()
    .click();
  await device(page).getByRole("menuitem", { name: "Theme" }).press("Enter");
  await device(page).getByRole("menuitem", { name: "Light" }).press("Enter");
  await expect(html).toHaveAttribute("data-theme", "light");
  await expect(page.getByRole("button", { name: "Light" })).toHaveAttribute(
    "aria-pressed",
    "true"
  );
});

test("the catalogue shows at a size, on its section", async ({ page }) => {
  await page.goto("/proto/components?size=phone#forms");

  await expect(device(page).locator("section#forms")).toBeVisible();
  expect(await deviceWidth(page)).toBe(390);
  await expect(device(page).getByTestId("proto-bar")).toHaveCount(0);
  await expect(page).toHaveURL(/\/proto\/components\?size=phone#forms$/);
});

test.describe("on a real phone", () => {
  test.use({
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
  });

  test("there is no switch, only the page", async ({ page }) => {
    await page.goto("/proto/links/pinned?scene=normal&size=phone");

    await expect(
      page.getByText("Tomato soup in twenty minutes").first()
    ).toBeVisible();
    await expect(page.locator("proto-sizes")).toBeHidden();
    await expect(page.locator("proto-sizes iframe")).toHaveCount(0);
  });
});

test("the catalogue shows each part in light and dark", async ({ page }) => {
  await page.goto("/proto/components");

  for (const id of [
    "text",
    "menu",
    "collection-cards",
    "link-cards",
    "link-lists",
    "video-player",
    "buttons",
    "forms",
  ]) {
    const section = page.locator(`section#${id}`);
    await expect(section.getByTestId("panel-light").first()).toBeVisible();
    await expect(section.getByTestId("panel-dark").first()).toBeVisible();
  }

  const menus = page.locator("section#menu").getByTestId("panel-dark");
  await expect(menus.getByText("You have no collections")).toBeVisible();
  await expect(menus.getByText(/^Donaudampf/).first()).toBeVisible();
  await expect(menus.locator(".skeleton").first()).toBeVisible();
});

for (const theme of ["light", "dark"])
  test(`every dialog opens in the ${theme} theme`, async ({ page }) => {
    test.setTimeout(300_000);
    await page.goto("/proto/components#dialogs");
    const openers = page.locator(
      `[data-testid^="dialog-"][data-testid$="${theme}"]`
    );
    await expect(openers.first()).toBeVisible();

    const ids = await openers.evaluateAll((all) =>
      all.map((button) => button.getAttribute("data-testid")!)
    );
    expect(ids.length).toBeGreaterThan(10);

    const dialog = page
      .getByTestId("modal-container")
      .or(page.getByRole("dialog"));

    for (const id of ids)
      await test.step(id, async () => {
        await page.getByTestId(id).click();
        await expect(dialog).toBeVisible();
        await expect(page.locator("html")).toHaveAttribute("data-theme", theme);

        // Outside it, which closes each of them
        await page.mouse.click(5, 450);
        await expect(dialog).toHaveCount(0);
      });
  });

test("an address opens one dialog, below the bar", async ({ page }) => {
  await page.goto("/proto/components?dialog=link&theme=dark");
  const dialog = page.getByRole("dialog");
  await expect(dialog).toBeVisible();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");

  const bar = await page.getByTestId("proto-bar").boundingBox();
  await expect
    .poll(async () => (await dialog.boundingBox())!.y)
    .toBeGreaterThanOrEqual(bar!.height);
});

test("the server has no API behind it", async ({ request }) => {
  for (const path of [
    "/api/v1/collections",
    "/api/v1/links/1",
    "/api/v1/archives/1?format=4",
    "/api/v1/auth/get-session",
  ]) {
    const response = await request.get(path);
    expect(response.status(), path).toBe(501);
    expect((await response.json()).response).toBe("Not in the prototype");
  }
});

// Stands in for YouTube's player: the tests ask no other site for anything
const FAKE_PLAYER = `<!doctype html><body style="background:#123"><script>
  const id = location.pathname.split("/").pop();
  const say = (message) => parent.postMessage(JSON.stringify(message), "*");
  let state = 1;
  addEventListener("message", ({ data }) => {
    const { event, func, args } = JSON.parse(data);
    if (event === "listening") {
      say({ event: "onReady", info: null });
      if (id === "AAAAAAAAAAA") say({ event: "onError", info: 150 });
      else say({ event: "infoDelivery", info: { playerState: 1, currentTime: 12 } });
      return;
    }
    document.body.dataset.asked =
      (document.body.dataset.asked || "") + " " + [func, ...args].join(",");
    if (func === "pauseVideo") state = 2;
    if (func === "playVideo") state = 1;
    say({ event: "infoDelivery", info: { playerState: state,
      ...(func === "seekTo" && { currentTime: args[0] }) } });
  });
</script>`;

test.describe("videos", () => {
  // Not the fixture's page, which fails on any request to another site. This
  // one collects them, so that each test says which it expects.
  const withVideos = base.extend<{ asked: string[] }>({
    asked: [
      async ({ page, baseURL }, use) => {
        const asked: string[] = [];
        page.on("request", (request) => {
          const url = new URL(request.url());
          if (url.protocol.startsWith("http") && !url.href.startsWith(baseURL!))
            asked.push(url.href);
        });
        await page.route(/youtube|vimeo/, (route) =>
          route.fulfill({ contentType: "text/html", body: FAKE_PLAYER })
        );
        await use(asked);
      },
      { auto: true },
    ],
  });

  const player = (page: Page) => page.getByTestId("video-player");
  const title = (page: Page) => page.getByTestId("video-title");
  // By its label: a card that can be dragged is a button too, around this one
  const sign = (page: Page, name: string) => page.getByLabel(`Play ${name}`);
  const FIRST = "The rabbit and the three bullies";
  const commands = (page: Page) =>
    player(page).frameLocator("iframe").locator("body");

  withVideos("nothing is asked before the click", async ({ page, asked }) => {
    await page.goto("/proto/collections/9?scene=videos");
    await expect(sign(page, FIRST)).toBeVisible();
    expect(asked).toEqual([]);

    await sign(page, FIRST).click();
    await expect(player(page)).toBeVisible();
    await expect.poll(() => asked.length).toBe(1);
    expect(asked[0]).toContain(
      "https://www.youtube-nocookie.com/embed/aqz-KE-bpKQ?"
    );
    // The card's own click opens the link's details
    await expect(page.getByRole("dialog")).toHaveCount(1);
  });

  withVideos("Escape closes it and returns to the card", async ({ page }) => {
    await page.goto("/proto/collections/9?scene=videos");
    await sign(page, FIRST).click();
    await expect(player(page)).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(player(page)).toHaveCount(0);
    await expect(sign(page, FIRST)).toBeFocused();
  });

  withVideos(
    "Previous and Next go past a page and an error",
    async ({ page, asked }) => {
      await page.goto("/proto/collections/9?scene=videos");
      await sign(page, FIRST).click();
      const previous = page.getByRole("button", { name: "Previous video" });
      const next = page.getByRole("button", { name: "Next video" });

      await expect(player(page).getByText("1 of 9")).toBeVisible();
      await expect(previous).toBeDisabled();

      await next.click();
      await expect(title(page)).toHaveText(/lost dragon/);
      await expect.poll(() => asked.at(-1)).toContain("start=80");
      await expect(next).toBeFocused();

      await page.keyboard.press("Shift+N");
      await expect(title(page)).toHaveText("One minute, upright");
      await next.click();
      await next.click();
      await expect(player(page).getByRole("alert")).toContainText(
        "doesn't play outside YouTube"
      );
      await expect(
        player(page)
          .getByRole("alert")
          .getByRole("link", { name: "Open on YouTube" })
      ).toHaveAttribute("href", /AAAAAAAAAAA/);

      await next.click();
      await expect(player(page).getByRole("alert")).toHaveCount(0);
      await next.click();
      await expect(
        player(page).getByRole("link", { name: "Open on Vimeo" })
      ).toBeVisible();
      await previous.click();
      await expect(title(page)).toHaveText(/a rope and a stranger/);
    }
  );

  withVideos("the keys reach the video from around it", async ({ page }) => {
    await page.goto("/proto/collections/9?scene=videos");
    await sign(page, FIRST).click();
    await expect(player(page)).toBeVisible();
    // Until the player has said that it plays
    await page.waitForTimeout(1000);

    await page.keyboard.press("Space");
    await expect(commands(page)).toHaveAttribute("data-asked", / pauseVideo$/);
    await page.keyboard.press("Space");
    await expect(commands(page)).toHaveAttribute("data-asked", / playVideo$/);
    await page.keyboard.press("ArrowRight");
    await expect(commands(page)).toHaveAttribute("data-asked", / seekTo,17,/);
  });

  withVideos(
    "it plays from a link's details, which stay open",
    async ({ page }) => {
      await page.goto("/proto/collections/9?scene=videos");
      // Forced: what can't be dragged is marked as disabled, though a click works
      await page.getByText(FIRST).first().click({ force: true });
      const details = page.getByRole("dialog");
      await sign(page, FIRST).last().click();
      await expect(player(page).getByText("1 of 9")).toBeVisible();
      await player(page).getByRole("button", { name: "Next video" }).click();
      await expect(title(page)).toHaveText(/lost dragon/);

      await page.keyboard.press("Escape");
      await expect(player(page)).toHaveCount(0);
      await expect(details).toBeVisible();
    }
  );

  withVideos(
    "it plays from the link's page, a list and a search",
    async ({ page }) => {
      await page.goto("/proto/links/51?scene=videos");
      await sign(page, FIRST).click();
      await expect(player(page).getByText("1 of 9")).toBeVisible();

      await page.evaluate(() => localStorage.setItem("viewMode", "list"));
      await page.goto("/proto/collections/9?scene=videos");
      await sign(page, FIRST).click();
      await expect(player(page).getByText("1 of 9")).toBeVisible();

      await page.goto("/proto/search?q=rabbit&scene=videos");
      await sign(page, FIRST).click();
      await expect(player(page).getByText("2 of 2")).toBeVisible();
    }
  );

  withVideos("a part repeats, slower", async ({ page }) => {
    await page.goto("/proto/collections/9?scene=videos");
    await sign(page, FIRST).click();
    const practice = page.getByTestId("video-practice");
    await practice.getByRole("button", { name: "0.5×" }).click();
    await expect(commands(page)).toHaveAttribute(
      "data-asked",
      / setPlaybackRate,0.5$/
    );

    await practice.getByRole("textbox", { name: "Starts here" }).fill("0:10");
    await practice.getByRole("textbox", { name: "Ends here" }).fill("0:20");
    await page.keyboard.press("Enter");
    await expect(commands(page)).toHaveAttribute("data-asked", / seekTo,10,/);
    await expect(
      practice.getByRole("button", { name: "Repeat" })
    ).toHaveAttribute("aria-pressed", "true");
  });
});
