import { expect, type Page, test } from "@playwright/test";
import { token } from "../playwright.config.ts";

/** Enough apps of different repositories to fill more rows than fit, each with the given summary */
const manyApps = (page: Page, summary?: string) =>
  page.route(/\/api\/catalog\?.*sort=trending/, async (route) => {
    const response = await route.fetch();
    const body = await response.json();
    const [first] = body.entries;
    const entries = Array.from({ length: 60 }, (_, index) => ({
      ...first,
      id: `app-${index}`,
      name: `App ${index}`,
      repo: `example/app-${index}`,
      summary: summary ?? first.summary,
    }));
    await route.fulfill({ response, json: { ...body, entries } });
  });

/**
 * The rows end inside the window with "Show all" below them, and one row more would not have fit: the grid shows
 * the full rows that fit on one screen
 */
const rowsFitTheWindow = async (page: Page, bottom: number) => {
  const cards = page.getByRole("tabpanel").getByRole("listitem");
  await expect(cards.first()).toBeVisible();
  const showAll = page.getByRole("link", { name: "Show all" });
  await expect
    .poll(async () => {
      const box = await showAll.boundingBox();
      return box ? box.y + box.height : Number.POSITIVE_INFINITY;
    })
    .toBeLessThanOrEqual(bottom);
  const last = await cards.last().boundingBox();
  const button = await showAll.boundingBox();
  if (!last || !button) throw new Error("no cards or no Show all");
  // One more row (its height and the gap) would push Show all below the window
  expect(button.y + button.height + last.height + 12).toBeGreaterThan(bottom);
};

// An answer still under way when a test ends would fail it
test.afterEach(({ page }) => page.unrouteAll({ behavior: "wait" }));

test("Discover shows the rows that fit the window, after the app of the week has loaded above them", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await manyApps(page);
  // The featured apps arrive after the list, as they can on a slow start
  await page.route(/\/api\/featured/, async (route) => {
    await new Promise((resolve) => setTimeout(resolve, 500));
    await route.fallback();
  });
  await page.goto(`/?token=${token}`);
  await expect(page.getByRole("link", { name: /App of the week/ })).toBeVisible();
  await rowsFitTheWindow(page, 900);
});

test("Discover's cards end where the window ends when their summaries take two lines", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 850 });
  await manyApps(
    page,
    "A summary long enough to wrap onto a second line in a card of this width, and then some",
  );
  await page.goto(`/?token=${token}`);
  await expect(page.getByRole("link", { name: /App of the week/ })).toBeVisible();
  await rowsFitTheWindow(page, 850);
});
