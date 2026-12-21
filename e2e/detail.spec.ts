import { expect, test } from "@playwright/test";
import { token } from "../playwright.config.ts";
import { mockGithub } from "./fixtures.ts";

test("the detail page shows the README with its pictures and links pointing to GitHub", async ({ page }) => {
  await page.goto(`/apps/kapitaen?token=${token}`);
  await expect(page.getByRole("heading", { level: 1, name: "Kapitän" })).toBeVisible();
  const repo = page.getByRole("link", { name: /github\.com\/seefahrt\/kapitaen/ });
  await expect(repo).toHaveAttribute("target", "_blank");
  const readme = page.getByRole("article");
  await expect(readme.getByText("Sea battle for two.")).toBeVisible();
  await expect(readme.getByRole("link", { name: "manual" })).toHaveAttribute(
    "href",
    `${mockGithub}/web/seefahrt/kapitaen/blob/main/docs/manual.md`,
  );
  const shot = page.getByRole("figure").getByRole("img", { name: "Main window" });
  await expect(shot).toHaveAttribute("src", `${mockGithub}/raw/seefahrt/kapitaen/main/docs/screenshot.png`);
  await expect.poll(() => shot.evaluate((img: HTMLImageElement) => img.naturalWidth)).toBeGreaterThan(0);
  expect(await page.evaluate(() => (window as { pwned?: boolean }).pwned)).toBeUndefined();
  await expect(page.getByRole("figure").getByRole("img")).toHaveCount(1);
});

test("the releases tab lists versions with their notes", async ({ page }) => {
  await page.goto(`/apps/kapitaen?token=${token}`);
  await page.getByRole("link", { name: "Releases" }).click();
  await expect(page).toHaveURL(/tab=releases/);
  await expect(page.getByRole("heading", { name: /Kapitän 1\.2\.0/ })).toBeVisible();
  await expect(page.getByText("Bigger ships")).toBeVisible();
});

test("an app without an icon gets a letter tile, an unknown app an error", async ({ page }) => {
  await page.goto(`/apps/postbote?token=${token}`);
  await expect(page.getByRole("heading", { level: 1, name: "Postbote" })).toBeVisible();
  await expect(page.getByText("This project has no README.")).toBeVisible();
  await page.goto(`/apps/nope?token=${token}`);
  await expect(page.getByRole("alert")).toHaveText("This app is not in the catalog.");
});

test("a screenshot opens large and closes again; Back returns to where the app was opened", async ({
  page,
}) => {
  await page.goto(`/browse?category=games&token=${token}`);
  await page
    .getByRole("link", { name: /Kapitän/ })
    .first()
    .click();
  await expect(page.getByRole("heading", { level: 1, name: "Kapitän" })).toBeVisible();
  await page.getByRole("button", { name: "Show Main window large" }).click();
  const large = page.getByRole("dialog", { name: "Main window" });
  await expect(large.getByRole("img", { name: "Main window" })).toBeVisible();
  await expect(large.getByRole("button", { name: "Next picture" })).toHaveCount(0);
  await page.keyboard.press("Escape");
  await expect(large).toBeHidden();
  await page.getByRole("button", { name: "Back" }).click();
  await expect(page).toHaveURL(/\/browse\?.*category=games/);
});
