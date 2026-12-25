import { expect, type Page, test } from "@playwright/test";
import { token } from "../playwright.config.ts";

const search = (page: Page) => page.getByRole("searchbox", { name: "Search apps" });

test("typing slowly on Discover keeps the focus and every letter", async ({ page }) => {
  await page.goto(`/?token=${token}`);
  await search(page).click();
  // Slower than the wait before the search opens its page, so the page changes in the middle of the word
  await page.keyboard.type("kapit", { delay: 320 });
  await expect(page).toHaveURL(/q=kapit$/);
  await expect(search(page)).toHaveValue("kapit");
  await expect(search(page)).toBeFocused();
  await expect(page).toHaveTitle("kapit – Imageladen");
  // Back leaves the search at once, not letter by letter
  await page.goBack();
  await expect(page).toHaveURL(/\/$/);
  await expect(search(page)).toHaveValue("");
});

test("Back from a search leads to the category it began in, and a link drops what was typed", async ({
  page,
}) => {
  await page.goto(`/?token=${token}`);
  const nav = page.getByRole("navigation", { name: "Main navigation" });
  await nav.getByRole("link", { name: /^Games/ }).click();
  await expect(page).toHaveURL(/category=games$/);
  await search(page).click();
  await page.keyboard.type("kap", { delay: 60 });
  await expect(page).toHaveURL(/q=kap/);
  await page.goBack();
  await expect(page).toHaveURL(/category=games$/);
  await expect(search(page)).toHaveValue("");
  await page.keyboard.type("github.com/a/b", { delay: 10 });
  await nav.getByRole("link", { name: /^Office/ }).click();
  await expect(page).toHaveURL(/category=office$/);
  await expect(search(page)).toHaveValue("");
});

test("a letter typed while the search answers is not lost", async ({ page }) => {
  await page.goto(`/?token=${token}`);
  await search(page).click();
  await page.keyboard.type("kapitaen", { delay: 60 });
  await expect(page).toHaveURL(/q=kapitaen$/);
  await expect(search(page)).toHaveValue("kapitaen");
});

test("the arrow keys move between the lists of Discover", async ({ page }) => {
  await page.goto(`/?token=${token}`);
  await page.getByRole("tab", { selected: true }).focus();
  await page.keyboard.press("ArrowLeft");
  const last = page.getByRole("tab").last();
  await expect(last).toBeFocused();
  await expect(last).toHaveAttribute("aria-selected", "true");
  await page.keyboard.press("ArrowRight");
  await expect(page.getByRole("tab").first()).toHaveAttribute("aria-selected", "true");
});

test("says so when the service is gone, and reads everything again once it is back", async ({ page }) => {
  await page.goto(`/?token=${token}`);
  await expect(page.getByRole("link", { name: /App of the week/ })).toBeVisible();
  // Every request fails as without a service; the open event stream is not affected by the route
  const requests = ["**/api/installed", "**/api/updates/check"];
  for (const url of requests) await page.route(url, (route) => route.abort("connectionrefused"));
  await page.goto(`/installed?token=${token}`);
  await expect(page.getByText("Imageladen's service does not answer.", { exact: false })).toBeVisible();
  for (const url of requests) await page.unroute(url);
  await page.getByRole("button", { name: "Try again" }).click();
  await expect(page.getByRole("heading", { name: "Installed" })).toBeVisible();
  await expect(page.getByText("does not answer", { exact: false })).toHaveCount(0);
});

test("a lost connection to the service shows on every page until it is back", async ({ page }) => {
  let down = true;
  await page.route("**/api/events*", (route) =>
    down
      ? route.abort("connectionrefused")
      : route.fulfill({ contentType: "text/event-stream", body: "retry: 60000\n\n: here\n\n" }),
  );
  await page.goto(`/settings?token=${token}`);
  const notice = page.getByRole("alert").filter({ hasText: "service does not answer" });
  await expect(notice).toBeVisible({ timeout: 10_000 });
  down = false;
  await expect(notice).toHaveCount(0, { timeout: 10_000 });
});

test("a link typed as owner/repo is taken, and changing it drops what was found", async ({ page }) => {
  await page.goto(`/?token=${token}`);
  await page.getByRole("button", { name: "Add from GitHub" }).click();
  const dialog = page.getByRole("dialog");
  const link = dialog.getByRole("textbox");
  await link.fill("github.com/matrose/logbuch");
  await dialog.getByRole("button", { name: "Check" }).click();
  const install = dialog.getByRole("button", { name: "Install" });
  await expect(install).toBeEnabled();
  await link.fill("github.com/matrose/other");
  await expect(install).toBeDisabled();
});

test("links in a README lead to its headings", async ({ page }) => {
  await page.route("**/api/apps/kapitaen/readme", async (route) => {
    const response = await route.fetch();
    const body = await response.json();
    const html = `<p><a href="#readme-far">Far</a></p><div style="height:3000px"></div><details><summary>More</summary><h3 id="readme-far">Far away</h3><a href="https://x.example">Next</a></details>`;
    await route.fulfill({ response, json: { ...body, html } });
  });
  await page.goto(`/apps/kapitaen?token=${token}`);
  await page.getByRole("link", { name: "Far", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Far away" })).toBeInViewport();
  await expect(page).toHaveURL(/kapitaen$/);
  // Tab goes on from there, not from the table of contents
  await page.keyboard.press("Tab");
  await expect(page.getByRole("link", { name: "Next" })).toBeFocused();
});

const at = "2026-12-20T10:00:00.000Z";
const versionOnDisk = (version: string, day: string) => ({
  ...{ version, file: `/${version}`, asset: "a.AppImage", size: 1, digest: "", pinned: false },
  ...{ installedAt: day, activatedAt: day },
});
const kapitaen = {
  ...{ id: "kapitaen", name: "Kapitän", repo: "matrose/kapitaen", source: "catalog", mode: "auto" },
  ...{ desktopFile: "/a.desktop", iconFiles: [], installedAt: at, updatedAt: at, checkedAt: at },
  ...{ activeVersion: "v1.0.0", latestVersion: "v1.1.0", assetChoice: null, sandbox: false },
  versions: [versionOnDisk("v1.0.0", at)],
};

test("a refused update says so although another action of the row began meanwhile", async ({ page }) => {
  const answered = Promise.withResolvers<void>();
  await page.route("**/api/installed", (route) => route.fulfill({ json: [kapitaen] }));
  await page.route("**/api/updates/check", (route) => route.fulfill({ json: [] }));
  await page.route("**/api/installed/kapitaen/sandbox", (route) => route.fulfill({ json: kapitaen }));
  await page.route("**/api/installed/kapitaen/update", async (route) => {
    await answered.promise;
    await route.fulfill({ status: 429, json: { code: "rate_limited" } });
  });
  await page.goto(`/installed?token=${token}`);
  await page.getByRole("button", { name: "Update", exact: true }).click();
  await page
    .getByRole("button", { name: /Kapitän/ })
    .last()
    .click();
  await page.getByRole("menuitem", { name: "Restrict access to files" }).click();
  answered.resolve();
  await expect(page.getByText(/request limit/)).toBeVisible();
  await expect(page.getByRole("button", { name: "Update", exact: true })).toBeEnabled();
});

test("an app that does not start after an update offers the version before", async ({ page }) => {
  const now = new Date().toISOString();
  const versions = [versionOnDisk("v1.1.0", now), versionOnDisk("v1.0.0", at)];
  const app = { ...kapitaen, activeVersion: "v1.1.0", versions };
  await page.route("**/api/installed", (route) => route.fulfill({ json: [app] }));
  await page.route("**/api/updates/check", (route) => route.fulfill({ json: [] }));
  await page.route("**/api/installed/kapitaen/open", (route) =>
    route.fulfill({ status: 409, json: { code: "open_failed" } }),
  );
  const asked = page.waitForRequest("**/api/installed/kapitaen/version");
  await page.route("**/api/installed/kapitaen/version", (route) =>
    route.fulfill({ json: { app: "kapitaen", version: "v1.0.0" } }),
  );
  await page.goto(`/installed?token=${token}`);
  await page.getByRole("button", { name: "Open", exact: true }).click();
  await page.getByRole("button", { name: "Back to v1.0.0 and stay there" }).click();
  // Pinned, or the next update would bring the broken version back
  expect((await asked).postDataJSON()).toEqual({ version: "v1.0.0", pin: true });
  await expect(page.getByText("The app did not start.")).toHaveCount(0);
});

test("/ and Ctrl+K lead to the search from every page", async ({ page }) => {
  await page.goto(`/settings?token=${token}`);
  await page.getByRole("heading", { name: "Settings", level: 1 }).waitFor();
  await page.keyboard.press("/");
  await expect(search(page)).toBeFocused();
  await page.keyboard.type("a/b");
  await expect(search(page)).toHaveValue("a/b");
  await page.getByRole("heading", { level: 1 }).click();
  await page.keyboard.press("Control+k");
  await expect(search(page)).toBeFocused();
  // In a narrow window the open menu makes way
  await page.setViewportSize({ width: 500, height: 800 });
  await page.getByRole("button", { name: "Open menu" }).click();
  await page.keyboard.press("Control+k");
  await expect(page.getByRole("button", { name: "Open menu" })).toHaveAttribute("aria-expanded", "false");
  await expect(search(page)).toBeFocused();
});

test("a search without results in a category goes on in all of them", async ({ page }) => {
  await page.goto(`/browse?q=kapitaen&category=office&token=${token}`);
  await page.getByRole("button", { name: "Search all categories" }).click();
  await expect(page).toHaveURL(/browse\?q=kapitaen$/);
  await expect(page.getByRole("link", { name: /Kapitän/ }).first()).toBeVisible();
});
