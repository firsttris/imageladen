import { expect, type Page, test } from "@playwright/test";
import { DEMO_PORT } from "./demo-server.ts";
import { mockGithub } from "./fixtures.ts";

/**
 * The demo on GitHub Pages: the interface on its API in the page, the catalog next to it and GitHub straight from
 * the browser. GitHub is answered by the mock, as in the other tests.
 */
const demo = `http://127.0.0.1:${DEMO_PORT}/`;

async function githubToMock(page: Page) {
  await page.route(/^https:\/\/(api\.github\.com|raw\.githubusercontent\.com)\//, async (route) => {
    const url = new URL(route.request().url());
    const prefix = url.host === "api.github.com" ? "api" : "raw";
    const response = await route.fetch({ url: `${mockGithub}/${prefix}${url.pathname}${url.search}` });
    await route.fulfill({ response, headers: { ...response.headers(), "access-control-allow-origin": "*" } });
  });
}

const nav = (page: Page) => page.getByRole("navigation", { name: "Main navigation" });

// An answer still under way when a test ends would fail it
test.afterEach(({ page }) => page.unrouteAll({ behavior: "wait" }));

test.beforeEach(async ({ page }) => {
  await githubToMock(page);
});

test("the demo shows Discover with its banner and a way to the real app and the docs", async ({ page }) => {
  await page.goto(demo);
  const banner = page.getByRole("complementary", { name: "Demo" });
  await expect(banner).toContainText("Install downloads the AppImage");
  await expect(banner.getByRole("link", { name: "Download Imageladen" })).toHaveAttribute(
    "href",
    "https://github.com/firsttris/imageladen/releases/latest",
  );
  await expect(nav(page).getByRole("link", { name: "Documentation" })).toBeVisible();
  await expect(page.getByRole("tablist")).toBeVisible();
});

test("search, open an app with its README, install it: the file downloads and the app is on Installed", async ({
  page,
}) => {
  await page.goto(demo);
  await page.getByRole("searchbox").first().fill("Kapitän");
  await page.getByRole("searchbox").first().press("Enter");
  await page
    .getByRole("link", { name: /Kapitän/ })
    .first()
    .click();
  await expect(page).toHaveURL(/#\/apps\/kapitaen/);
  await expect(page.getByText("Sea battle for two.")).toBeVisible();
  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: "Install", exact: true }).click();
  expect((await download).suggestedFilename()).toMatch(/Kapitaen-.*\.AppImage/);
  await expect(page.getByText(/installed, you'll find it in the start menu/)).toBeVisible();
  await nav(page)
    .getByRole("link", { name: /Installed/ })
    .click();
  await expect(page.getByRole("heading", { name: "Installed" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Kapitän" })).toBeVisible();
});

test("what needs the computer says so", async ({ page }) => {
  await page.goto(`${demo}#/settings`);
  await expect(page.getByRole("heading", { name: "Window" })).toBeVisible();
  await page.getByRole("textbox", { name: /token/i }).fill("ghp_x");
  await page.getByRole("button", { name: /Save/ }).first().click();
  await expect(
    page.getByText("This needs Imageladen on your computer; the demo cannot do it."),
  ).toBeVisible();
});

test("the banner sits in the page, so the sidebar keeps the height of the window", async ({ page }) => {
  await page.goto(demo);
  await expect(page.getByRole("complementary", { name: "Demo" })).toBeVisible();
  const sidebar = await nav(page).boundingBox();
  const window = page.viewportSize();
  expect(sidebar?.y).toBe(0);
  expect(sidebar?.height).toBe(window?.height);
});
