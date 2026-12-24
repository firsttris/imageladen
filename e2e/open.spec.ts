import { expect, test } from "@playwright/test";
import { token } from "../playwright.config.ts";

// The own window always opens at "/" so that its Wayland app id stays the same (PLAN.md, "Settled after
// release 0.0.1"); the start page forwards ?open= to the page the desktop action asked for.

test("forward the desktop actions from the start page", async ({ page }) => {
  await page.goto(`/?token=${token}&open=installed`);
  await expect(page).toHaveURL(/\/installed(\?|$)/);
  await expect(page.getByRole("heading", { name: "Installed", level: 1 })).toBeVisible();

  await page.goto(`/?token=${token}&open=nonsense`);
  await expect(page).not.toHaveURL(/\/installed/);
});

test("say so when the window's key is no longer valid", async ({ page }) => {
  await page.goto("/installed?code=used-before");
  await expect(page.getByText("This window is no longer connected to Imageladen.")).toBeVisible();
});
