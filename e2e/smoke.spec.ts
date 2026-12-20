import { expect, test } from "@playwright/test";
import { token } from "../playwright.config.ts";

test("the interface reaches the API with the token from the start URL", async ({ page }) => {
  await page.goto(`/?token=${token}`);
  await expect(page.getByText(/^Version \d+\.\d+\.\d+/)).toBeVisible();
  await expect(page).toHaveURL(/\/$/);
});
