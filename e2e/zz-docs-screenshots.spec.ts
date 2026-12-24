import { expect, type Page, test } from "@playwright/test";
import { token } from "../playwright.config.ts";

// The pictures of the README and the documentation (docs/screenshot-*.png, light and dark), taken against the
// e2e service with the made-up apps of e2e/showcase: no data of the real catalog appears in them. Only `bun run
// docs:screenshots` runs this file (DOCS_SCREENSHOTS=1), alone, so it sets up the state it shows itself.
test.skip(!process.env.DOCS_SCREENSHOTS, "only for bun run docs:screenshots");
test.describe.configure({ mode: "serial" });
test.use({ viewport: { width: 1440, height: 900 } });

const schemes = [
  { scheme: "light", suffix: "" },
  { scheme: "dark", suffix: "-dark" },
] as const;

const badge = `<svg xmlns="http://www.w3.org/2000/svg" width="90" height="20"><rect width="90" height="20" rx="3" fill="#555"/><rect x="38" width="52" height="20" rx="3" fill="#4c1"/><text x="6" y="14" font-family="sans-serif" font-size="11" fill="#fff">build</text><text x="44" y="14" font-family="sans-serif" font-size="11" fill="#fff">passing</text></svg>`;

test.beforeEach(async ({ page }) => {
  await page.route("https://img.shields.io/**", (route) =>
    route.fulfill({ contentType: "image/svg+xml", body: badge }),
  );
});

async function shoot(page: Page, name: string) {
  for (const { scheme, suffix } of schemes) {
    await page.emulateMedia({ colorScheme: scheme });
    await page.waitForLoadState("networkidle");
    await page.screenshot({ path: `docs/screenshot-${name}${suffix}.png` });
  }
}

test("discover", async ({ page }) => {
  await page.goto(`/?token=${token}`);
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await shoot(page, "discover");
});

test("detail page with README", async ({ page }) => {
  await page.goto(`/apps/kapitaen?token=${token}`);
  await expect(page.getByRole("heading", { level: 1, name: "Kapitän" })).toBeVisible();
  await shoot(page, "detail");
});

test("installed apps with an update", async ({ page }) => {
  await page.goto(`/apps/kapitaen?tab=releases&token=${token}`);
  await page.getByRole("button", { name: "Install this version v1.1.0" }).click();
  await expect(page.getByText("Active version")).toBeVisible({ timeout: 15_000 });
  await page.goto(`/installed?token=${token}`);
  await expect(page.getByText("Update available: v1.1.0 → v1.2.0")).toBeVisible();
  const icon = page.locator('img[src$="/icons/kapitaen.svg"]');
  await expect(icon).toHaveJSProperty("complete", true);
  await shoot(page, "installed");
  await page
    .getByRole("button", { name: /^More for / })
    .first()
    .click();
  await page.getByRole("menuitem", { name: "Switch version" }).click();
  const dialog = page.getByRole("dialog", { name: "Switch version" });
  // The dialog opens with the versions on disk; the newer one comes with the releases from GitHub
  await expect(dialog.getByText("Latest version")).toBeVisible();
  await shoot(page, "versions");
});

test("add from GitHub", async ({ page }) => {
  await page.goto(`/?token=${token}`);
  await page.getByRole("button", { name: "+ Add from GitHub" }).click();
  const dialog = page.getByRole("dialog", { name: "Add from GitHub" });
  await dialog.getByLabel("Repository link").fill("https://github.com/matrose/logbuch");
  await dialog.getByRole("button", { name: "Check" }).click();
  await expect(dialog.getByText("AppImage found in the newest release")).toBeVisible();
  await shoot(page, "add-github");
});

test("settings", async ({ page }) => {
  await page.goto(`/settings?token=${token}`);
  await expect(page.getByRole("heading", { level: 1, name: "Settings" })).toBeVisible();
  await shoot(page, "settings");
});
