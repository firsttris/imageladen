import { expect, test } from "@playwright/test";
import { token } from "../playwright.config.ts";

test("Discover shows the app of the week, a collection and the top charts", async ({ page }) => {
  await page.goto(`/?token=${token}`);
  await expect(page.getByRole("link", { name: /App of the week/ })).toBeVisible();
  await page.getByRole("link", { name: /Works offline/ }).click();
  await expect(page.getByRole("heading", { name: "Works offline" })).toBeVisible();
  await expect(page.getByRole("link", { name: /Notizkiste/ })).toBeVisible();
});

test("a category lists its apps and the search narrows them", async ({ page }) => {
  await page.goto(`/?token=${token}`);
  await page
    .getByRole("navigation", { name: "Main navigation" })
    .getByRole("link", { name: "Games" })
    .click();
  await expect(page.getByRole("heading", { name: "Games" })).toBeVisible();
  await expect(page.getByRole("link", { name: /Kapitän/ })).toBeVisible();
  await page.getByRole("searchbox", { name: "Search apps" }).fill("notes");
  await expect(page).toHaveURL(/q=notes/);
  await expect(page.getByText("0 results for “notes”")).toBeVisible();
});

test("search over all apps, sorted by name", async ({ page }) => {
  await page.goto(`/browse?q=api&token=${token}`);
  await expect(page.getByText(/results for “api”/)).toBeVisible();
  await page.getByRole("link", { name: "Name" }).click();
  await expect(page).toHaveURL(/sort=name/);
  // The list loads again after the sort changes; wait for it instead of reading it at once
  await expect(page.getByRole("main").getByRole("listitem").nth(1)).toBeVisible();
});

test("Retry on Discover loads the top charts again after they failed", async ({ page }) => {
  let failures = 1;
  await page.route(/\/api\/catalog\?.*sort=trending/, async (route) => {
    if (failures-- > 0)
      return route.fulfill({
        status: 503,
        contentType: "application/json",
        body: '{"code":"catalog_unavailable"}',
      });
    return route.fallback();
  });
  await page.goto(`/?token=${token}`);
  await page.getByRole("alert").getByRole("button", { name: "Try again" }).click();
  // The first app of the list; how many follow depends on the window (cardsThatFit)
  await expect(page.getByRole("tabpanel").getByRole("link", { name: /Kapitän/ })).toBeVisible();
});

test("Discover shows one notice when the catalog cannot be loaded", async ({ page }) => {
  // Without a catalog every catalog request answers 503 (server/api/routes/catalog.ts)
  await page.route(/\/api\/(featured|catalog\?)/, (route) =>
    route.fulfill({ status: 503, contentType: "application/json", body: '{"code":"catalog_unavailable"}' }),
  );
  await page.goto(`/?token=${token}`);
  await expect(page.getByRole("alert")).toHaveCount(1);
});

test("Discover shows the lists as tabs, each app with what it is and its stars", async ({ page }) => {
  await page.goto(`/?token=${token}`);
  const panel = page.getByRole("tabpanel");
  await expect(page.getByRole("tab", { name: "Trending" })).toHaveAttribute("aria-selected", "true");
  await page.getByRole("tab", { name: "Popular" }).click();
  await expect(
    panel.getByRole("link", { name: /Pinselstrich.*Painting program.*2,200 stars/ }),
  ).toBeVisible();
  // New: the most recently made repository first (Kapitän, then Postbote in the sample catalog)
  await page.getByRole("tab", { name: "New" }).click();
  await expect(panel.getByRole("listitem").first()).toContainText("Kapitän");
  await expect(panel.getByRole("listitem").nth(1)).toContainText("Postbote");
  await page.getByRole("tab", { name: "Updated" }).click();
  await expect(page.getByRole("tab", { name: "Updated" })).toHaveAttribute("aria-selected", "true");
  await expect(panel.getByRole("listitem").first()).toContainText("Kapitän");
  await page.getByRole("link", { name: "Show all" }).click();
  await expect(page).toHaveURL(/\/browse\?.*sort=updated/);
  await expect(page.getByRole("link", { name: "Trending" })).toBeVisible();
});

test("search and categories show apps as a grid or a list, and keep the choice", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto(`/browse?token=${token}`);
  const grid = page.getByRole("button", { name: "Grid" });
  await expect(grid).toHaveAttribute("aria-pressed", "true");
  const first = page.getByRole("link", { name: /Pinselstrich/ });
  const second = page.getByRole("link", { name: /Rohrpost/ });
  // Side by side in the grid
  await expect.poll(async () => (await second.boundingBox())?.y).toBe((await first.boundingBox())?.y);
  await page.getByRole("button", { name: "List" }).click();
  await expect
    .poll(async () => (await second.boundingBox())?.y ?? 0)
    .toBeGreaterThan((await first.boundingBox())?.y ?? 0);
  await page.reload();
  await expect(page.getByRole("button", { name: "List" })).toHaveAttribute("aria-pressed", "true");
  await page.getByRole("button", { name: "Grid" }).click();
});

test("the grid has columns after a search without results is cleared", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto(`/browse?q=zzzznothing&token=${token}`);
  await expect(page.getByText(/^0 results for/)).toBeVisible();
  await page.getByRole("searchbox", { name: "Search apps" }).fill("");
  const first = page.getByRole("link", { name: /Pinselstrich/ });
  const second = page.getByRole("link", { name: /Rohrpost/ });
  await expect(first).toBeVisible();
  await expect.poll(async () => (await second.boundingBox())?.y).toBe((await first.boundingBox())?.y);
});

test("a search is ordered by relevance until another sort is chosen", async ({ page }) => {
  await page.goto(`/browse?q=api&token=${token}`);
  const sorts = page.getByRole("navigation", { name: "Sort" });
  const chosen = sorts.locator("[aria-current]");
  await expect(chosen).toHaveText(["Relevance"]);
  await sorts.getByRole("link", { name: "Popular" }).click();
  await expect(chosen).toHaveText(["Popular"]);
  await sorts.getByRole("link", { name: "Relevance" }).click();
  await expect(chosen).toHaveText(["Relevance"]);
  await page.goto(`/browse?token=${token}`);
  await expect(chosen).toHaveText(["Popular"]);
  await expect(sorts.getByRole("link", { name: "Relevance" })).toHaveCount(0);
});

test("a mistyped search shows what it means and says so", async ({ page }) => {
  await page.goto(`/browse?q=notizkitse&token=${token}`);
  await expect(page.getByRole("link", { name: /Notizkiste/ }).first()).toBeVisible();
  await expect(page.getByText("1 results for “notizkiste” instead of “notizkitse”")).toBeVisible();
});

test("small and old projects can be left out, and brought back when nothing else is there", async ({
  page,
}) => {
  await page.goto(`/browse?category=utilities&token=${token}`);
  const apfelmus = page.getByRole("link", { name: /Apfelmus/ });
  await expect(apfelmus).toBeVisible();
  const toggle = page.getByRole("button", { name: "Hide small and old" });
  await toggle.click();
  await expect(toggle).toHaveAttribute("aria-pressed", "true");
  await expect(apfelmus).toHaveCount(0);
  await page.reload();
  await expect(toggle).toHaveAttribute("aria-pressed", "true");
  await page.getByRole("button", { name: "Show small and old projects too" }).click();
  await expect(apfelmus).toBeVisible();
});
