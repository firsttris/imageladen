import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import { token } from "../playwright.config.ts";

// Every page of the route tree, checked with axe (checks pages keeps this list complete)
const pages = [
  "/",
  "/browse",
  "/browse?q=api",
  "/collections/offline",
  "/apps/kapitaen",
  "/apps/kapitaen?tab=releases",
  "/installed",
  "/settings",
];

for (const page of pages) {
  test(`page ${page} has no accessibility violations`, async ({ page: browser }) => {
    await browser.goto(`${page}${page.includes("?") ? "&" : "?"}token=${token}`);
    await expect(browser.getByRole("main")).toBeVisible();
    await expect(browser.getByRole("heading", { level: 1 })).toBeAttached();
    await browser.waitForLoadState("networkidle");
    const results = await new AxeBuilder({ page: browser }).analyze();
    expect(results.violations).toEqual([]);
  });
}
