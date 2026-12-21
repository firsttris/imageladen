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

/** No row lies wholly below the window's bottom: the last card starts inside the window */
const lastCardStartsAbove = (page: Page, bottom: number) =>
  expect
    .poll(async () => {
      const cards = page.getByRole("tabpanel").getByRole("listitem");
      await expect(cards.first()).toBeVisible();
      return (await cards.last().boundingBox())?.y ?? Number.POSITIVE_INFINITY;
    })
    .toBeLessThan(bottom);

test("Discover's cards end where the window ends, after the app of the week has loaded above them", async ({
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
  await expect(page.getByRole("link", { name: /App of the week Postbote/ })).toBeVisible();
  await lastCardStartsAbove(page, 900);
});

test("Discover's cards end where the window ends when their summaries take two lines", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 850 });
  await manyApps(
    page,
    "A summary long enough to wrap onto a second line in a card of this width, and then some",
  );
  await page.goto(`/?token=${token}`);
  await expect(page.getByRole("link", { name: /App of the week Postbote/ })).toBeVisible();
  await lastCardStartsAbove(page, 850);
});
