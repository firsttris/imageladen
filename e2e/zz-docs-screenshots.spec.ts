import { expect, type Page, test } from "@playwright/test";
import sharp from "sharp";
import { token } from "../playwright.config.ts";

// The pictures of the README and the documentation (docs/screenshot-*.png, light and dark), taken against the
// e2e service with its fixture catalog: no data of the real catalog appears in them. Only `bun run
// docs:screenshots` runs this file (DOCS_SCREENSHOTS=1), alone, so it sets up the state it shows itself.
test.skip(!process.env.DOCS_SCREENSHOTS, "only for bun run docs:screenshots");
test.describe.configure({ mode: "serial" });
test.use({ viewport: { width: 1440, height: 900 } });

const schemes = [
  { scheme: "light", suffix: "" },
  { scheme: "dark", suffix: "-dark" },
] as const;

/** A sea battle board for Kapitän's README picture, in place of the tests' plain square */
const cells = Array.from({ length: 100 }, (_, i) => i);
const ships = new Set([12, 13, 14, 15, 41, 51, 61, 37, 38, 77, 87, 97, 84]);
const hits = new Set([13, 14, 51, 87, 22, 55, 66, 3, 90]);
const board = (x0: number) =>
  cells
    .map((i) => {
      const x = x0 + (i % 10) * 40;
      const y = 120 + Math.floor(i / 10) * 40;
      const fill = ships.has(i) ? "#475569" : "#0ea5e9";
      const mark = hits.has(i)
        ? `<circle cx="${x + 20}" cy="${y + 20}" r="9" fill="${ships.has(i) ? "#ef4444" : "#f8fafc"}"/>`
        : "";
      return `<rect x="${x + 2}" y="${y + 2}" width="36" height="36" rx="6" fill="${fill}"/>${mark}`;
    })
    .join("");
const gamePicture = sharp(
  Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="960" height="580">
  <rect width="960" height="580" fill="#0c4a6e"/>
  <text x="60" y="80" font-family="sans-serif" font-size="32" font-weight="700" fill="#f8fafc">Kapitän · your fleet</text>
  <text x="520" y="80" font-family="sans-serif" font-size="32" font-weight="700" fill="#f8fafc">enemy waters</text>
  ${board(60)}${board(520)}</svg>`),
)
  .png()
  .toBuffer();
const badge = `<svg xmlns="http://www.w3.org/2000/svg" width="90" height="20"><rect width="90" height="20" rx="3" fill="#555"/><rect x="38" width="52" height="20" rx="3" fill="#4c1"/><text x="6" y="14" font-family="sans-serif" font-size="11" fill="#fff">build</text><text x="44" y="14" font-family="sans-serif" font-size="11" fill="#fff">passing</text></svg>`;

test.beforeEach(async ({ page }) => {
  await page.route("**/docs/screenshot.png", async (route) =>
    route.fulfill({ contentType: "image/png", body: await gamePicture }),
  );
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
  await shoot(page, "installed");
  await page.getByRole("button", { name: "Switch version" }).click();
  await expect(page.getByRole("dialog", { name: "Switch version" })).toBeVisible();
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
