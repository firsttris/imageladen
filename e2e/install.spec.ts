import { expect, test } from "@playwright/test";
import { token } from "../playwright.config.ts";

// Install, see it under Installed, remove: against the GitHub mock with a stand-in AppImage
test("install an app from its detail page and remove it again", async ({ page }) => {
  await page.goto(`/apps/kapitaen?token=${token}`);
  await page.getByRole("button", { name: "Install" }).click();
  await expect(page.getByText("v1.2.0 installed, you'll find it in the start menu")).toBeVisible();
  await expect(page.getByRole("button", { name: "Open" })).toBeVisible();

  await page
    .getByRole("navigation", { name: "Main navigation" })
    .getByRole("link", { name: /Installed/ })
    .click();
  await expect(page.getByRole("heading", { name: "Installed" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Kapitän" })).toBeVisible();
  await page.getByRole("button", { name: "Remove" }).click();
  await page.getByRole("button", { name: "Really remove Kapitän?" }).click();
  await expect(page.getByText("No apps installed yet.")).toBeVisible();
});
