import { readFileSync, writeFileSync } from "node:fs";
import { expect, test } from "@playwright/test";
import { token } from "../playwright.config.ts";

// An answer still under way when a test ends would fail it
test.afterEach(({ page }) => page.unrouteAll({ behavior: "wait" }));

// The settings page (PLAN.md, "Part 4: Interface" 8). Other specs run at the same time against the same
// service, so this one changes only what they do not depend on: the token and notifications. The daily
// check would call the runner's systemctl and is covered by the tests of the command line.

test("store a GitHub token without ever showing it, and switch notifications off and on", async ({
  page,
}) => {
  await page.goto(`/installed?token=${token}`);
  await page
    .getByRole("navigation", { name: "Main navigation" })
    .getByRole("link", { name: "Settings" })
    .click();
  await expect(page.getByRole("heading", { name: "Settings", level: 1 })).toBeVisible();

  const field = page.getByLabel("GitHub token");
  await field.fill("ghp_e2e_secret");
  await page.getByRole("button", { name: "Save" }).first().click();
  await expect(page.getByText("A token is stored.")).toBeVisible();
  await expect(field).toHaveValue("");
  expect(await page.content()).not.toContain("ghp_e2e_secret");
  await page.getByRole("button", { name: "Remove token" }).click();
  await expect(page.getByText("A token is stored.")).toBeHidden();

  const notifications = page.getByRole("checkbox", { name: "Notify me after the daily check" });
  await expect(notifications).toBeChecked();
  await notifications.uncheck();
  await page.reload();
  await expect(notifications).not.toBeChecked();
  await notifications.check();
  await expect(notifications).toBeChecked();
});

test("add a folder to scan as ~/…, see it on Installed and remove it again", async ({ page }) => {
  await page.goto(`/installed?token=${token}`);
  await expect(page.getByText(/Looks in ~\/Applications, ~\/AppImages, ~\/Downloads/).first()).toBeVisible();
  await page.getByRole("link", { name: "Change folders" }).first().click();
  await expect(page).toHaveURL(/\/settings#folders/);
  await page.getByLabel("Folder to add").fill("~/Software/");
  await page.getByRole("button", { name: "Add folder" }).click();
  const added = page.getByRole("button", { name: "Remove ~/Software" });
  await expect(added).toBeVisible();
  await page.getByLabel("Folder to add").fill("Software");
  await expect(page.getByRole("button", { name: "Add folder" })).toBeDisabled();
  await added.click();
  await expect(added).toBeHidden();
  await expect(page.getByRole("button", { name: "Remove ~/AppImages" })).toBeVisible();
});

test("the install folder shows as ~/… and takes only a new absolute folder", async ({ page }) => {
  // Saving another folder would move the installs of the specs running at the same time; the command line
  // tests cover that it is used (server/cli/install.test.ts)
  await page.goto(`/settings?token=${token}`);
  const field = page.getByLabel("Install folder");
  await expect(field).toHaveValue("~/Applications");
  const save = page.locator("#install-folder").getByRole("button", { name: "Save" });
  await expect(save).toBeDisabled();
  await field.fill("Software");
  await expect(save).toBeDisabled();
  await field.fill("~/Applications/");
  await expect(save).toBeDisabled();
  await field.fill("~/Software");
  await expect(save).toBeEnabled();
});

test("language and colours change at once and stay after a reload", async ({ page }) => {
  // Other specs read the same service's texts, so this page alone sees the change
  const chosen: Record<string, unknown> = {};
  await page.route("**/api/settings", async (route) => {
    const change = route.request().method() === "PUT" ? route.request().postDataJSON() : {};
    Object.assign(chosen, change);
    const response = await route.fetch({ method: "GET", postData: undefined });
    await route.fulfill({ response, json: { ...(await response.json()), ...chosen } });
  });
  const background = () => page.evaluate(() => getComputedStyle(document.body).backgroundColor);
  await page.emulateMedia({ colorScheme: "light" });
  await page.goto(`/settings?token=${token}`);
  await page.getByRole("combobox", { name: "Colours" }).click();
  await page.getByRole("option", { name: "Dark" }).click();
  await expect.poll(background).toBe("rgb(9, 9, 11)");
  await page.getByRole("combobox", { name: "Language" }).click();
  await page.getByRole("option", { name: "Deutsch" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Einstellungen" })).toBeVisible();
  await expect(page.locator("html")).toHaveAttribute("lang", "de");

  await page.reload();
  await expect(page.getByRole("heading", { level: 1, name: "Einstellungen" })).toBeVisible();
  expect(await background()).toBe("rgb(9, 9, 11)");
  await page.getByRole("combobox", { name: "Sprache" }).click();
  await page.getByRole("option", { name: "Systemsprache" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Settings" })).toBeVisible();
});

test("save the list of apps and load one, with what became of each app", async ({ page }, info) => {
  await page.goto(`/settings?token=${token}`);
  const saving = page.waitForEvent("download");
  await page.getByRole("button", { name: "Save list" }).click();
  const download = await saving;
  expect(download.suggestedFilename()).toBe("imageladen-apps.json");
  expect(JSON.parse(readFileSync(await download.path(), "utf8"))).toMatchObject({ imageladen: 1 });

  const load = async (content: string) => {
    const file = info.outputPath("apps.json");
    writeFileSync(file, content);
    await page.locator('input[type="file"]').setInputFiles(file);
  };
  await load("[]");
  await expect(page.getByRole("alert")).toHaveText("This file is not a list saved by Imageladen.");

  // The service of this run is shared: the answer comes from here, for an app no other spec knows
  await page.route("**/api/app-list", (route) =>
    route.fulfill({
      status: 202,
      json: {
        started: [{ id: "dampfer", name: "Dampfer" }],
        present: ["Kapitän", "Logbuch"],
        failed: [{ name: "Gone", error: { code: "no_release" } }],
      },
    }),
  );
  await load(JSON.stringify({ imageladen: 1, apps: [] }));
  await expect(page.getByText("1 app is being installed. 2 were already there.")).toBeVisible();
  await expect(page.getByRole("listitem").filter({ hasText: "Dampfer" })).toContainText("Waiting");
  await expect(page.getByRole("listitem").filter({ hasText: "Gone" })).toContainText("no release yet");
});
