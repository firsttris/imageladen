import { expect, test } from "@playwright/test";
import { token } from "../playwright.config.ts";
import { mockGithub, PNG } from "./fixtures.ts";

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

test("the large view stays on its picture when an earlier one fails to load while it is open", async ({
  page,
}) => {
  const shots = ["First", "Second", "Third"].map((alt) => ({ src: `https://shots.test/${alt}.png`, alt }));
  await page.route("**/api/apps/kapitaen/readme", (route) =>
    route.fulfill({ json: { html: "<p>Sea battle for two.</p>", images: shots, url: mockGithub } }),
  );
  const failSecond = Promise.withResolvers<void>();
  await page.route("https://shots.test/**", async (route) => {
    if (route.request().url().endsWith("Second.png")) {
      await failSecond.promise;
      return route.abort();
    }
    return route.fulfill({ body: Buffer.from(PNG), contentType: "image/png" });
  });
  await page.goto(`/apps/kapitaen?token=${token}`);
  await page.getByRole("button", { name: "Show Third large" }).click();
  const large = page.getByRole("dialog");
  await expect(large.getByRole("img", { name: "Third" })).toBeVisible();
  failSecond.resolve();
  await expect(page.getByRole("button", { name: "Show Second large" })).toHaveCount(0);
  await expect(large.getByRole("img", { name: "Third" })).toBeAttached();
  await expect(large.getByText("2 of 2")).toBeVisible();
});

test("the large view keeps its buttons clear of the window's edge and the page still behind it", async ({
  page,
}) => {
  const shots = ["First", "Second"].map((alt) => ({ src: `https://shots.test/${alt}.png`, alt }));
  await page.route("**/api/apps/kapitaen/readme", (route) =>
    route.fulfill({
      json: {
        html: `<p>Sea battle for two.</p>${"<p>More.</p>".repeat(80)}`,
        images: shots,
        url: mockGithub,
      },
    }),
  );
  await page.route("https://shots.test/**", (route) =>
    route.fulfill({ body: Buffer.from(PNG), contentType: "image/png" }),
  );
  await page.setViewportSize({ width: 900, height: 600 });
  await page.goto(`/apps/kapitaen?token=${token}`);
  await page.getByRole("button", { name: "Show First large" }).click();
  const large = page.getByRole("dialog");
  await expect(large.getByRole("img", { name: "First" })).toBeVisible();
  // The page behind does not scroll, so no scroll bar sits beside the buttons
  expect(await page.evaluate(() => document.documentElement.clientWidth)).toBe(900);
  for (const name of ["Close", "Next picture"]) {
    const box = await large.getByRole("button", { name }).boundingBox();
    expect(900 - ((box?.x ?? 0) + (box?.width ?? 0))).toBeGreaterThanOrEqual(24);
  }
  await page.keyboard.press("Escape");
  await expect(large).toBeHidden();
  // The lock goes once the large view has unmounted, a moment after the dialog closed
  await expect.poll(() => page.evaluate(() => document.documentElement.style.overflow)).toBe("");
});

test("README pictures take the size GitHub gives them for their height attribute", async ({ page }) => {
  // A 100×30 badge. Outside a <picture> GitHub takes the height as a limit (ente/ente: height="40", upscayl/upscayl:
  // height="50px"), inside one as the height (helix-editor/helix: height="128")
  const badge =
    '<svg xmlns="http://www.w3.org/2000/svg" width="100" height="30"><rect width="100" height="30"/></svg>';
  await page.route("https://shots.test/**", (route) =>
    route.fulfill({ body: badge, contentType: "image/svg+xml" }),
  );
  await page.route("**/api/apps/kapitaen/readme", (route) =>
    route.fulfill({
      json: {
        html: [
          '<img alt="Limited" height="15" style="max-height:15px" src="https://shots.test/a.svg">',
          '<img alt="Below the limit" height="60" style="max-height:60px" src="https://shots.test/b.svg">',
          '<picture><img alt="In a picture" height="60" style="max-height:60px" src="https://shots.test/c.svg"></picture>',
          '<img alt="Width" width="50" src="https://shots.test/d.svg">',
        ].join(" "),
        images: [],
        url: mockGithub,
      },
    }),
  );
  await page.goto(`/apps/kapitaen?token=${token}`);
  const size = async (name: string) => {
    const img = page.getByRole("article").getByRole("img", { name });
    await expect.poll(() => img.evaluate((i: HTMLImageElement) => i.complete && i.naturalWidth)).toBeTruthy();
    const box = await img.boundingBox();
    return [Math.round(box?.width ?? 0), Math.round(box?.height ?? 0)];
  };
  expect(await size("Limited")).toEqual([50, 15]);
  expect(await size("Below the limit")).toEqual([100, 30]);
  expect(await size("In a picture")).toEqual([200, 60]);
  expect(await size("Width")).toEqual([50, 15]);
});

test("the README fills a wide window while its pictures keep the size they have on GitHub", async ({
  page,
}) => {
  // storytold/photocraft sets its screenshots to width="100%", alone and in table cells of width="50%"; the service
  // limits them to the space they have on github.com (server/github/picture-width.ts)
  const shot =
    '<svg xmlns="http://www.w3.org/2000/svg" width="3000" height="1500"><rect width="3000" height="1500"/></svg>';
  await page.setViewportSize({ width: 2400, height: 1000 });
  await page.route("https://shots.test/**", (route) =>
    route.fulfill({ body: shot, contentType: "image/svg+xml" }),
  );
  await page.route("**/api/apps/kapitaen/readme", (route) =>
    route.fulfill({
      json: {
        html: [
          '<p align="center"><img alt="Full" width="100%" style="max-width:min(100%,830px)" src="https://shots.test/a.svg"></p>',
          '<table><tr><td width="50%"><img alt="Left" width="100%" style="max-width:min(100%,415px)" src="https://shots.test/b.svg"></td>',
          '<td width="50%"><img alt="Right" width="100%" style="max-width:min(100%,415px)" src="https://shots.test/c.svg"></td></tr></table>',
        ].join(""),
        images: [],
        url: mockGithub,
      },
    }),
  );
  await page.goto(`/apps/kapitaen?token=${token}`);
  const width = async (name: string) => {
    const img = page.getByRole("article").getByRole("img", { name });
    await expect.poll(() => img.evaluate((i: HTMLImageElement) => i.complete && i.naturalWidth)).toBeTruthy();
    return Math.round((await img.boundingBox())?.width ?? 0);
  };
  expect((await page.getByRole("article").boundingBox())?.width).toBeGreaterThan(1500);
  expect(await width("Full")).toBe(830);
  expect(await width("Left")).toBe(415);
});

test("the facts tell the size and the checksum when asked, as that costs a request", async ({ page }) => {
  await page.goto(`/apps/kapitaen?token=${token}`);
  await page.getByRole("button", { name: "Look up the size" }).click();
  await expect(page.getByRole("term").filter({ hasText: "Checksum" })).toBeVisible();
  await expect(page.getByRole("definition").filter({ hasText: /^\d+ MB$/ })).toBeVisible();
});
