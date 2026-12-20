import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import { token } from "../playwright.config.ts";

// Install, update, switch version, remove (PLAN.md, "Part 5"): against the GitHub mock with a stand-in AppImage.
// Both tests change the same app of the one service, so they run one after the other.
test.describe.configure({ mode: "serial" });

test("install an app from its detail page and remove it again", async ({ page }) => {
  await page.goto(`/apps/kapitaen?token=${token}`);
  await page.getByRole("button", { name: "Install", exact: true }).click();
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

test("install an older version, update it, switch back with a pin and remove it", async ({ page }) => {
  await page.goto(`/apps/kapitaen?tab=releases&token=${token}`);
  await page.getByRole("button", { name: "Install this version v1.1.0" }).click();
  await expect(page.getByText("Active version")).toBeVisible({ timeout: 15_000 });

  await page.goto(`/installed?token=${token}`);
  await expect(page.getByText("Update available: v1.1.0 → v1.2.0")).toBeVisible();
  await expect(page.getByRole("link", { name: /1 updates/ })).toBeVisible();
  await page.getByRole("button", { name: "Update", exact: true }).click();
  await expect(page.getByText("v1.2.0 · up to date")).toBeVisible();

  await page.getByRole("button", { name: "Switch version" }).click();
  const dialog = page.getByRole("dialog", { name: "Switch version" });
  await expect(dialog.getByText("Still on disk, available at once")).toBeVisible();
  expect((await new AxeBuilder({ page }).include("dialog").analyze()).violations).toEqual([]);
  await dialog.getByRole("button", { name: "Switch back v1.1.0" }).click();
  await expect(dialog.getByText("Kapitän · current v1.1.0")).toBeVisible();
  await dialog.getByRole("checkbox", { name: "Stay on v1.1.0 and install no updates (pin)" }).check();
  await expect(dialog.getByText("Installed · pinned")).toBeVisible();
  await dialog.getByRole("button", { name: "Done" }).click();

  await expect(page.getByText("v1.1.0 · pinned, newer version v1.2.0 available")).toBeVisible();
  await expect(page.getByRole("button", { name: "Update", exact: true })).toHaveCount(0);
  await page.getByRole("button", { name: "Remove" }).click();
  await page.getByRole("button", { name: "Really remove Kapitän?" }).click();
  await expect(page.getByText("No apps installed yet.")).toBeVisible();
});
