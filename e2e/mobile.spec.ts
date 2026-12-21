import { expect, type Page, test } from "@playwright/test";
import { token } from "../playwright.config.ts";

/**
 * A phone, or a window narrower than 780px: the page comes first, the navigation waits behind the menu button.
 * Nothing may be wider than the window.
 */
test.use({ viewport: { width: 390, height: 844 }, hasTouch: true });

const nav = (page: Page) => page.getByRole("navigation", { name: "Main navigation" });
const menuButton = (page: Page) => page.getByRole("button", { name: "Open menu" });

const fitsTheWidth = (page: Page) =>
  page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);

test("the page comes first; the menu opens the navigation and closes on the way to a page", async ({
  page,
}) => {
  await page.goto(`/?token=${token}`);
  await expect(page.getByRole("searchbox", { name: "Search apps" })).toBeInViewport();
  await expect(nav(page)).toBeHidden();
  await expect(menuButton(page)).toHaveAttribute("aria-expanded", "false");
  await menuButton(page).click();
  await expect(nav(page)).toBeVisible();
  await nav(page).getByRole("link", { name: "Games" }).click();
  await expect(page).toHaveURL(/category=games/);
  await expect(nav(page)).toBeHidden();
  await expect(page.getByRole("heading", { name: "Games", level: 1 })).toBeInViewport();
});

test("Escape and a tap beside the menu close it", async ({ page }) => {
  await page.goto(`/?token=${token}`);
  await menuButton(page).click();
  await expect(nav(page)).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(nav(page)).toBeHidden();
  await menuButton(page).click();
  await page.mouse.click(370, 700);
  await expect(nav(page)).toBeHidden();
});

for (const path of ["/", "/browse?category=games", "/apps/kapitaen", "/installed", "/settings"])
  test(`${path} is no wider than a phone`, async ({ page }) => {
    await page.goto(`${path}${path.includes("?") ? "&" : "?"}token=${token}`);
    await expect(page.getByRole("main")).toBeVisible();
    await page.waitForLoadState("networkidle");
    expect(await fitsTheWidth(page)).toBe(true);
  });
