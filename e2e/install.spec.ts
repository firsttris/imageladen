import AxeBuilder from "@axe-core/playwright";
import { expect, type Page, type Route, test } from "@playwright/test";
import { token } from "../playwright.config.ts";
import { EGLANTINE, PNG } from "./fixtures.ts";

// Install, update, switch version, remove (PLAN.md, "Part 5"): against the GitHub mock with a stand-in AppImage.
// Both tests change the same app of the one service, so they run one after the other.
test.describe.configure({ mode: "serial" });

/**
 * Holds the POST to an API path until the returned function is called: the service looks up the release on
 * GitHub before it answers, and the interface has to show that at once.
 */
async function holdPost(page: Page, path: string) {
  const held = Promise.withResolvers<void>();
  const handler = async (route: Route) => {
    if (route.request().method() !== "POST") return route.fallback();
    await held.promise;
    return route.fallback();
  };
  await page.route(`**/api/${path}`, handler);
  return async () => {
    held.resolve();
    await page.unroute(`**/api/${path}`, handler);
  };
}

/** Chooses an item of the menu in an app's row on "Installed" */
async function choose(page: Page, app: string, item: string) {
  await page.getByRole("button", { name: `More for ${app}` }).click();
  await page.getByRole("menuitem", { name: item }).click();
}

test("install an app from its detail page and remove it again", async ({ page }) => {
  await page.goto(`/apps/kapitaen?token=${token}`);
  const release = await holdPost(page, "installed");
  const install = page.getByRole("button", { name: "Install", exact: true });
  await install.click();
  // Before the service answers: the button is busy and the status says what happens
  await expect(install).toBeDisabled();
  await expect(install).toHaveAttribute("aria-busy", "true");
  await expect(page.getByText("Looking up the release …")).toBeVisible();
  await release();
  await expect(page.getByText("v1.2.0 installed, you'll find it in the start menu")).toBeVisible();
  await expect(page.getByRole("button", { name: "Open" })).toBeVisible();

  await page
    .getByRole("navigation", { name: "Main navigation" })
    .getByRole("link", { name: /Installed/ })
    .click();
  await expect(page.getByRole("heading", { name: "Installed" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Kapitän" })).toBeVisible();
  await choose(page, "Kapitän", "Remove");
  await page.getByRole("button", { name: "Really remove Kapitän?" }).click();
  await expect(page.getByText("No apps installed yet.")).toBeVisible();
});

test("the detail page updates and removes an installed app, and cards mark it", async ({ page }) => {
  await page.goto(`/apps/kapitaen?tab=releases&token=${token}`);
  await page.getByRole("button", { name: "Install this version v1.1.0" }).click();
  await expect(page.getByText("Active version")).toBeVisible({ timeout: 15_000 });
  const headers = { authorization: `Bearer ${token}` };
  await page.request.post("/api/updates/check", { headers, data: { force: true } });
  await page.goto(`/apps/kapitaen?token=${token}`);
  await expect(page.getByText("Update available: v1.1.0 → v1.2.0")).toBeVisible();
  await page.getByRole("button", { name: "Update", exact: true }).click();
  await expect(page.getByText("v1.2.0 installed, you'll find it in the start menu")).toBeVisible();
  await expect(page.getByRole("button", { name: "Update", exact: true })).toHaveCount(0);

  await page.goto(`/browse?category=games&token=${token}`);
  const card = page.getByRole("link", { name: /Kapitän/ });
  await expect(card.getByText("Installed", { exact: true })).toBeVisible();
  await card.click();
  await page.getByRole("button", { name: "Remove", exact: true }).click();
  await page.getByRole("button", { name: "Really remove Kapitän?" }).click();
  await expect(page.getByRole("button", { name: "Install", exact: true })).toBeVisible();
  await expect(page.getByText("you'll find it in the start menu")).toHaveCount(0);
});

test("install an older version, update it, switch back with a pin and remove it", async ({ page }) => {
  await page.goto(`/apps/kapitaen?tab=releases&token=${token}`);
  await page.getByRole("button", { name: "Install this version v1.1.0" }).click();
  await expect(page.getByText("Active version")).toBeVisible({ timeout: 15_000 });

  // The catalog's icon shows in the list and in "Switch version" (the fixture catalog has no icon files)
  await page.route("**/catalog-files/icons/kapitaen.webp", (route) =>
    route.fulfill({ contentType: "image/png", body: Buffer.from(PNG) }),
  );
  const icon = 'img[src="/catalog-files/icons/kapitaen.webp"]';
  await page.goto(`/installed?token=${token}`);
  await expect(page.getByRole("listitem").locator(icon)).toBeVisible();
  await expect(page.getByText("Update available: v1.1.0 → v1.2.0")).toBeVisible();
  await expect(page.getByRole("link", { name: /1 update$/ })).toBeVisible();
  // The notes of what the update brings, before it is installed
  await page.getByRole("button", { name: "What's new in Kapitän" }).click();
  const news = page.getByRole("dialog", { name: "What's new in Kapitän" });
  await expect(news.getByRole("heading", { level: 3 })).toHaveText([/^v1\.2\.0/]);
  expect((await new AxeBuilder({ page }).include("dialog").analyze()).violations).toEqual([]);
  await news.getByRole("button", { name: "Close" }).click();
  const update = page.getByRole("button", { name: "Update", exact: true });
  // An error of the lookup shows in the row, and the button can be clicked again
  await page.route("**/api/installed/kapitaen/update", (route) =>
    route.fulfill({ status: 429, json: { code: "rate_limited" } }),
  );
  await update.click();
  await expect(page.getByText("GitHub's request limit is used up.", { exact: false })).toBeVisible();
  await expect(update).toBeEnabled();
  await page.unroute("**/api/installed/kapitaen/update");

  const release = await holdPost(page, "installed/kapitaen/update");
  await update.click();
  await expect(update).toBeDisabled();
  await expect(update).toHaveAttribute("aria-busy", "true");
  await expect(page.getByText("Looking for the newest version …")).toBeVisible();
  await release();
  await expect(page.getByText("v1.2.0 · up to date")).toBeVisible();

  // The update mode: the interface's own dropdown, with the keyboard as with the mouse
  const mode = page.getByRole("combobox", { name: "Updates for Kapitän" });
  await expect(mode).toHaveText("Automatic");
  await mode.click();
  await expect(page.getByRole("option", { name: /Notify/ })).toBeVisible();
  await page.getByRole("option", { name: /Manual/ }).click();
  await expect(mode).toHaveText("Manual");
  await mode.focus();
  await page.keyboard.press("Enter");
  await page.getByRole("option", { name: /Automatic/ }).press("Enter");
  await expect(mode).toHaveText("Automatic");
  // Saving the choice keeps the keyboard on the dropdown instead of dropping it to the page
  await expect(mode).toBeFocused();

  await choose(page, "Kapitän", "Switch version");
  const dialog = page.getByRole("dialog", { name: "Switch version" });
  await expect(dialog.getByText("Still on disk, available at once")).toBeVisible();
  await expect(dialog.locator(icon)).toBeVisible();
  expect((await new AxeBuilder({ page }).include("dialog").analyze()).violations).toEqual([]);
  await dialog.getByRole("button", { name: "Switch back v1.1.0" }).click();
  await expect(dialog.getByText("Kapitän · current v1.1.0")).toBeVisible();
  await dialog.getByRole("checkbox", { name: "Stay on v1.1.0 and install no updates (pin)" }).check();
  await expect(dialog.getByText("Installed · pinned")).toBeVisible();
  await dialog.getByRole("button", { name: "Done" }).click();

  // The version kept for going back takes space, which the menu gives free
  const row = page.getByRole("listitem").filter({ hasText: "Kapitän" });
  await expect(row.getByText(/^1 MB, 1 MB of it in earlier versions$/)).toBeVisible();
  await choose(page, "Kapitän", "Delete earlier versions (1 MB)");
  await expect(row.getByText("1 MB", { exact: true })).toBeVisible();

  await expect(page.getByText("v1.1.0 · pinned, newer version v1.2.0 available")).toBeVisible();
  await expect(page.getByRole("button", { name: "Update", exact: true })).toHaveCount(0);
  await choose(page, "Kapitän", "Remove");
  await page.getByRole("button", { name: "Really remove Kapitän?" }).click();
  await expect(page.getByText("No apps installed yet.")).toBeVisible();
});

test("the menu of an installed app works with the keyboard, and removing can be called off", async ({
  page,
}) => {
  await page.goto(`/apps/kapitaen?token=${token}`);
  await page.getByRole("button", { name: "Install", exact: true }).click();
  await expect(page.getByRole("button", { name: "Open" })).toBeVisible({ timeout: 15_000 });
  await page.goto(`/installed?token=${token}`);
  const more = page.getByRole("button", { name: "More for Kapitän" });
  await more.press("Enter");
  await expect(page.getByRole("menuitem", { name: "Switch version" })).toBeFocused();
  expect((await new AxeBuilder({ page }).include('[role="menu"]').analyze()).violations).toEqual([]);
  await page.keyboard.press("Escape");
  await expect(more).toBeFocused();
  await more.press("Enter");
  await expect(page.getByRole("menuitem", { name: "Switch version" })).toBeFocused();
  await page.keyboard.press("End");
  await expect(page.getByRole("menuitem", { name: "Remove" })).toBeFocused();
  await page.keyboard.press("Enter");
  const confirm = page.getByRole("button", { name: "Really remove Kapitän?" });
  await expect(confirm).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(confirm).toHaveCount(0);
  await choose(page, "Kapitän", "Remove");
  await confirm.click();
  await expect(page.getByText("No apps installed yet.")).toBeVisible();
});

test("an update that runs can be cancelled in its row", async ({ page }) => {
  // An app the service has no job of, so its own events do not speak against the made-up one
  await page.route("**/api/installed", async (route) => {
    const app = {
      ...{ id: "dampfer", name: "Dampfer", repo: "seefahrt/dampfer", source: "catalog", mode: "auto" },
      ...{ activeVersion: "v1.1.0", latestVersion: "v1.2.0", desktopFile: "", iconFiles: [], versions: [] },
      ...{ installedAt: "2026-12-01", updatedAt: "2026-12-01", checkedAt: "2026-12-01", assetChoice: null },
    };
    await route.fulfill({ json: [app] });
  });
  const job = { phase: "download", app: "dampfer", received: 10 * 1024 ** 2, total: 80 * 1024 ** 2 };
  await page.route("**/api/jobs", (route) => route.fulfill({ json: [job] }));
  await page.goto(`/installed?token=${token}`);
  await expect(page.getByText("10 MB of 80 MB")).toBeVisible();
  await expect(page.getByRole("button", { name: "Update", exact: true })).toHaveCount(0);
  const cancelled = page.waitForRequest((request) => request.method() === "DELETE");
  await page.route("**/api/jobs/dampfer", (route) => route.fulfill({ json: { cancelled: true } }));
  await page.getByRole("button", { name: "Cancel the update of Dampfer" }).click();
  expect((await cancelled).url()).toContain("/api/jobs/dampfer");
});

test("an update with several AppImages asks which file, in place, and remembers it", async ({
  page,
  request,
}) => {
  const headers = { authorization: `Bearer ${token}` };
  // The older release had one file under an older name: nothing tells which build of v1.2.0 to take
  const installing = await request.post("/api/installed", {
    headers,
    data: { app: EGLANTINE, version: "v1.1.0" },
  });
  expect(installing.status()).toBe(202);

  await page.goto(`/installed?token=${token}`);
  const row = page.getByRole("listitem").filter({ has: page.getByRole("link", { name: "Eglantine" }) });
  await expect(row.getByText("Update available: v1.1.0 → v1.2.0")).toBeVisible({ timeout: 15_000 });
  // Not from the catalog: the tile with its letter
  await expect(row.getByText("E", { exact: true })).toBeVisible();
  await row.getByRole("button", { name: "Update", exact: true }).click();

  const dialog = page.getByRole("dialog", { name: "Which file?" });
  await expect(dialog.getByText("Release v1.2.0 has several AppImages for this computer.")).toBeVisible();
  await expect(dialog.getByRole("listitem")).toHaveCount(2);
  await expect(dialog.getByText("eglantine_v1.2.0_linux-x86_64.AppImage", { exact: true })).toBeVisible();
  await expect(dialog.getByText("eglantine_v1.2.0_linux-aarch64.AppImage")).toHaveCount(0);
  expect((await new AxeBuilder({ page }).include("dialog").analyze()).violations).toEqual([]);
  await dialog.getByRole("button", { name: "Choose eglantine_v1.2.0_linux-x86_64-pgo.AppImage" }).click();
  await expect(dialog).toHaveCount(0);
  await expect(row.getByText("v1.2.0 · up to date")).toBeVisible({ timeout: 15_000 });

  const installed = (await (await request.get("/api/installed", { headers })).json()) as {
    id: string;
    assetChoice: string | null;
    versions: { version: string; asset: string }[];
  }[];
  const eglantine = installed.find((app) => app.id === "eglantine");
  expect(eglantine?.assetChoice).toBe("eglantine_{version}_linux-x86_64-pgo.appimage");
  expect(eglantine?.versions.find((item) => item.version === "v1.2.0")?.asset).toBe(
    "eglantine_v1.2.0_linux-x86_64-pgo.AppImage",
  );

  await choose(page, "Eglantine", "Remove");
  await row.getByRole("button", { name: "Really remove Eglantine?" }).click();
  await expect(page.getByRole("link", { name: "Eglantine" })).toHaveCount(0);
});

test("add a repository outside the catalog from its GitHub link", async ({ page }) => {
  await page.goto(`/?token=${token}`);
  await page.getByRole("button", { name: "+ Add from GitHub" }).click();
  const dialog = page.getByRole("dialog", { name: "Add from GitHub" });
  await dialog.getByLabel("Repository link").fill("https://github.com/matrose/logbuch");
  await dialog.getByRole("button", { name: "Check" }).click();
  await expect(dialog.getByText("matrose/logbuch · 1,240 stars")).toBeVisible();
  await expect(dialog.getByText("AppImage found in the newest release")).toBeVisible();
  await expect(dialog.getByText("Not in the catalog and checked by nobody")).toBeVisible();
  await expect(dialog.getByRole("radio", { name: /Logbuch-0\.9\.2-x86_64\.AppImage/ })).toBeChecked();
  expect((await new AxeBuilder({ page }).include("dialog").analyze()).violations).toEqual([]);
  await dialog.getByRole("button", { name: "Add and install" }).click();
  await expect(dialog.getByText("v0.9.2 installed, you'll find it in the start menu")).toBeVisible();
  await dialog.getByRole("button", { name: "Close" }).click();

  await page.goto(`/installed?token=${token}`);
  // The name the AppImage's own entry gives, not the repository's
  await expect(page.getByRole("link", { name: "Logbuch" })).toHaveAttribute(
    "href",
    "https://github.com/matrose/logbuch",
  );
  await choose(page, "Logbuch", "Remove");
  await page.getByRole("button", { name: "Really remove Logbuch?" }).click();
  await expect(page.getByRole("link", { name: "Logbuch" })).toHaveCount(0);
});

test("a GitHub link pasted into the search opens the dialog, which leads a catalog app to its page", async ({
  page,
}) => {
  await page.goto(`/browse?token=${token}`);
  await page.getByRole("searchbox").fill("https://github.com/seefahrt/kapitaen");
  const dialog = page.getByRole("dialog", { name: "Add from GitHub" });
  await expect(dialog.getByText("Kapitän is in the catalog.")).toBeVisible();
  await dialog.getByRole("link", { name: "Open its page" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Kapitän" })).toBeVisible();
});

test("adopt an AppImage found in the downloads", async ({ page }) => {
  await page.goto(`/installed?token=${token}`);
  await expect(page.getByText("1 AppImage found that is not managed yet")).toBeVisible();
  await page.getByRole("button", { name: "Review and adopt" }).click();
  const dialog = page.getByRole("dialog", { name: "Adopt AppImages" });
  await expect(dialog.getByText("No repository known, gets no updates")).toBeVisible();
  await expect(dialog.getByText("Adopted, they get a start menu entry")).toBeVisible();
  expect((await new AxeBuilder({ page }).include("dialog").analyze()).violations).toEqual([]);
  await dialog.getByRole("button", { name: "Adopt werkzeug.AppImage" }).click();
  await expect(dialog.getByText("Nothing left to adopt.")).toBeVisible();
  await dialog.getByRole("button", { name: "Done" }).click();
  await expect(page.getByText("Werkzeug", { exact: true })).toBeVisible();
  await expect(page.getByText("1 AppImage found")).toHaveCount(0);
});

test("files that cannot be adopted are still listed, without an adopt button", async ({ page }) => {
  const file = {
    ...{ size: 10, modifiedAt: "2026-12-01", updateInfo: null, repo: null, app: null, version: null },
    ...{ duplicate: null, incomplete: false },
  };
  const items = [
    { ...file, path: "/home/u/Downloads/halb.AppImage", name: "halb.AppImage", incomplete: true },
    {
      ...{ ...file, path: "/home/u/Downloads/kopie.AppImage", name: "kopie.AppImage" },
      duplicate: { app: "dampfer", name: "Dampfer", version: "v1.0.0" },
    },
  ];
  await page.route("**/api/scan", (route) => route.fulfill({ json: items }));
  await page.goto(`/installed?token=${token}`);
  await expect(page.getByText("2 AppImages found that cannot be adopted.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Review and adopt" })).toHaveCount(0);
  await page.getByRole("button", { name: "Show files" }).click();
  const dialog = page.getByRole("dialog", { name: "Adopt AppImages" });
  await expect(dialog.getByText("Incomplete: the end of the file is missing.")).toBeVisible();
  await expect(dialog.getByText("Same file as the installed Dampfer v1.0.0")).toBeVisible();
  await expect(dialog.getByRole("button", { name: /^Adopt / })).toHaveCount(0);
  await expect(dialog.getByText("Adopted, they get a start menu entry")).toHaveCount(0);
  const incomplete = dialog.getByRole("listitem").filter({ hasText: "halb.AppImage" });
  await expect(incomplete.getByText("No repository known")).toHaveCount(0);
});

test("an app is restricted from its menu, and a refusal shows in its row", async ({ page }) => {
  const app = {
    ...{ id: "dampfer", name: "Dampfer", repo: "seefahrt/dampfer", source: "catalog", mode: "auto" },
    ...{ activeVersion: "v1.1.0", latestVersion: null, desktopFile: "", iconFiles: [], versions: [] },
    ...{ installedAt: "2026-12-01", updatedAt: "2026-12-01", checkedAt: "2026-12-01", assetChoice: null },
  };
  const state = { sandbox: false, works: false };
  await page.route("**/api/installed", (route) =>
    route.fulfill({ json: [{ ...app, sandbox: state.sandbox }] }),
  );
  await page.route("**/api/installed/dampfer/sandbox", (route) => {
    if (!state.works) return route.fulfill({ status: 409, json: { code: "sandbox_unavailable" } });
    state.sandbox = route.request().postDataJSON().on;
    return route.fulfill({ json: { ...app, sandbox: state.sandbox } });
  });
  await page.goto(`/installed?token=${token}`);
  await choose(page, "Dampfer", "Restrict access to files");
  await expect(page.getByText("This needs bubblewrap")).toBeVisible();
  state.works = true;
  await choose(page, "Dampfer", "Restrict access to files");
  await expect(page.getByText("No access to your files except Downloads")).toBeVisible();
  await choose(page, "Dampfer", "Allow access to files");
  await expect(page.getByText("No access to your files except Downloads")).toHaveCount(0);
});
