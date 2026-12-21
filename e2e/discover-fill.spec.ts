import { expect, test } from "@playwright/test";
import { token } from "../playwright.config.ts";

test("Discover's cards end where the window ends, after the app of the week has loaded above them", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  // Enough apps of different repositories to fill more rows than fit
  await page.route(/\/api\/catalog\?.*sort=trending/, async (route) => {
    const response = await route.fetch();
    const body = await response.json();
    const [first] = body.entries;
    const entries = Array.from({ length: 60 }, (_, index) => ({
      ...first,
      id: `app-${index}`,
      name: `App ${index}`,
      repo: `example/app-${index}`,
    }));
    await route.fulfill({ response, json: { ...body, entries } });
  });
  // The featured apps arrive after the list, as they can on a slow start
  await page.route(/\/api\/featured/, async (route) => {
    await new Promise((resolve) => setTimeout(resolve, 500));
    await route.fallback();
  });
  await page.goto(`/?token=${token}`);
  await expect(page.getByRole("link", { name: /App of the week Postbote/ })).toBeVisible();
  const cards = page.getByRole("tabpanel").getByRole("listitem");
  await expect(cards.first()).toBeVisible();
  // No row lies wholly below the window's bottom: the last card starts inside the window
  await expect
    .poll(async () => (await cards.last().boundingBox())?.y ?? Number.POSITIVE_INFINITY)
    .toBeLessThan(900);
});
