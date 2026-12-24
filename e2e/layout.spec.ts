import { expect, type Page, test } from "@playwright/test";
import { token } from "../playwright.config.ts";
import { categories } from "../shared/catalog.ts";

const TOTAL = 400;

/**
 * A category with many apps, served page by page like the real catalog (limit and offset). Every entry copies the
 * first app of the fixture's first page, fetched once: later pages of the fixture are empty, and a request still
 * open when the test leaves the page loses its answer.
 */
const longCategory = async (page: Page) => {
  let template: Promise<{ entries: Record<string, unknown>[] }> | undefined;
  await page.route(/\/api\/catalog\?.*category=games/, async (route) => {
    const url = new URL(route.request().url());
    const firstPage = new URL(url);
    firstPage.searchParams.set("offset", "0");
    template ??= route.fetch({ url: firstPage.toString() }).then((response) => response.json());
    const body = await template;
    const [first] = body.entries;
    const offset = Number(url.searchParams.get("offset") ?? 0);
    const limit = Number(url.searchParams.get("limit") ?? 50);
    const entries = Array.from({ length: Math.max(0, Math.min(limit, TOTAL - offset)) }, (_, index) => ({
      ...first,
      id: `game-${offset + index}`,
      name: `Game ${offset + index}`,
      repo: `example/game-${offset + index}`,
    }));
    await route.fulfill({ json: { ...body, entries, total: TOTAL } });
  });
};

/** Every category with apps, so the sidebar holds its longest list */
const allCategories = (page: Page) =>
  page.route(/\/api\/categories$/, async (route) => {
    const response = await route.fetch();
    const body = await response.json();
    const counts = Object.fromEntries(categories.map((category) => [category, 1]));
    await route.fulfill({ response, json: { ...body, ...counts } });
  });

const sidebar = (page: Page) => page.getByRole("navigation", { name: "Main navigation" });

/** Scrolls the page to its end until the list has loaded more than the first pages */
const scrollToEnd = async (page: Page) => {
  await expect(page.getByRole("link", { name: /Game 0/ })).toBeVisible();
  // The wheel over the list, not over the sidebar
  await page.mouse.move(900, 400);
  await expect
    .poll(async () => {
      await page.mouse.wheel(0, 4000);
      return page.evaluate(() => window.scrollY);
    })
    .toBeGreaterThan(6000);
};

/** Waits until the page holds still: a turn of the wheel can still arrive after scrollToEnd saw its position */
const scrollSettled = (page: Page) =>
  page.evaluate(
    () =>
      new Promise<void>((resolve) => {
        const check = (y: number, still: number) => {
          if (still === 20) return resolve();
          requestAnimationFrame(() => check(window.scrollY, window.scrollY === y ? still + 1 : 0));
        };
        check(window.scrollY, 0);
      }),
  );

// An answer still under way when a test ends would fail it
test.afterEach(({ page }) => page.unrouteAll({ behavior: "wait" }));

test("the sidebar stays in the window while a long category scrolls", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await longCategory(page);
  await page.goto(`/browse?category=games&token=${token}`);
  await scrollToEnd(page);
  const nav = sidebar(page);
  await expect(nav.getByRole("link", { name: "Discover" })).toBeInViewport();
  await expect(nav.getByRole("link", { name: "Installed" })).toBeInViewport();
  await expect(nav.getByRole("link", { name: "Games" })).toBeInViewport();
  await expect(nav.getByRole("link", { name: "Settings" })).toBeInViewport();
  const add = nav.getByRole("button", { name: "+ Add from GitHub" });
  await expect(add).toBeInViewport();
  await add.click();
  await expect(page.getByRole("dialog", { name: "Add from GitHub" })).toBeVisible();
});

test("a new page starts at the top and Back returns to where the list was", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await longCategory(page);
  await page.goto(`/browse?category=games&token=${token}`);
  await scrollToEnd(page);
  const scrolled = await page.evaluate(() => window.scrollY);
  await sidebar(page).getByRole("link", { name: "Installed" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Installed" })).toBeVisible();
  expect(await page.evaluate(() => window.scrollY)).toBe(0);
  await page.goBack();
  await expect(page.getByRole("heading", { level: 1, name: "Games" })).toBeVisible();
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(scrolled / 2);
});

test("in a low window only the category list scrolls, the sidebar's ends stay", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 420 });
  await allCategories(page);
  await page.goto(`/browse?category=games&token=${token}`);
  const nav = sidebar(page);
  const last = nav.getByRole("link", { name: "Other" });
  await expect(last).toBeAttached();
  await expect(last).not.toBeInViewport();
  await last.scrollIntoViewIfNeeded();
  await expect(last).toBeInViewport();
  await expect(nav.getByRole("link", { name: "Discover" })).toBeInViewport();
  await expect(nav.getByRole("button", { name: "+ Add from GitHub" })).toBeInViewport();
  await expect(nav.getByRole("link", { name: "Settings" })).toBeInViewport();
  // The page itself did not move, and nothing beside the sidebar scrolls sideways
  expect(await page.evaluate(() => [window.scrollX, window.scrollY])).toEqual([0, 0]);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
});

test("scroll bars are the slim ones, not the browser's with arrow buttons", async ({ page }) => {
  await page.emulateMedia({ colorScheme: "dark" });
  await page.goto(`/browse?category=games&token=${token}`);
  const list = sidebar(page).getByRole("link", { name: "Games" }).locator("xpath=ancestor::div[1]");
  const styles = await list.evaluate((element) => ({
    // A standard property set here would switch the pseudo-elements off (src/styles.css)
    standard: getComputedStyle(element).scrollbarWidth,
    width: getComputedStyle(element, "::-webkit-scrollbar").width,
    scheme: getComputedStyle(document.documentElement).colorScheme,
  }));
  expect(styles).toEqual({ standard: "auto", width: "12px", scheme: "light dark" });
});

test("in a narrow window the page comes first and the bar with the menu stays at the top", async ({
  page,
}) => {
  await page.setViewportSize({ width: 600, height: 800 });
  await longCategory(page);
  await page.goto(`/browse?category=games&token=${token}`);
  await expect(sidebar(page)).toBeHidden();
  await expect(page.getByRole("link", { name: /Game 0/ })).toBeInViewport();
  await page.mouse.move(300, 400);
  await page.mouse.wheel(0, 2000);
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(1000);
  await expect(page.getByRole("button", { name: "Open menu" })).toBeInViewport();
  await page.getByRole("button", { name: "Open menu" }).click();
  await expect(sidebar(page).getByRole("link", { name: "Discover" })).toBeInViewport();
  // The page behind the menu holds its place
  expect(await page.evaluate(() => window.scrollY)).toBeGreaterThan(1000);
});

test("Back from an app returns to the same apps of a long category", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await longCategory(page);
  await page.goto(`/browse?category=games&token=${token}`);
  await scrollToEnd(page);
  /** The name of the first app link whose top is in the window */
  const firstInView = () =>
    page.evaluate(() => {
      const links = [...document.querySelectorAll("main a[href^='/apps/']")] as HTMLElement[];
      return links.find((link) => link.getBoundingClientRect().top >= 0)?.textContent?.match(/Game \d+/)?.[0];
    });
  await scrollSettled(page);
  const before = await firstInView();
  expect(before).toBeDefined();
  // The list may still be loading pages below: click the link where it is now
  const clicked = await page.evaluate((name) => {
    const links = [...document.querySelectorAll("main a[href^='/apps/']")] as HTMLElement[];
    const link = links.find((one) => one.textContent?.match(/Game \d+/)?.[0] === name);
    link?.click();
    return link !== undefined;
  }, before);
  expect(clicked).toBe(true);
  await expect(page.getByRole("button", { name: "Back" })).toBeVisible();
  await page.getByRole("button", { name: "Back" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Games" })).toBeVisible();
  await expect.poll(firstInView).toBe(before);
});
