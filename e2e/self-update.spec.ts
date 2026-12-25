import { expect, type Page, test } from "@playwright/test";
import { token } from "../playwright.config.ts";

/**
 * Imageladen's own update at the foot of the sidebar. The e2e service is not set up as an app of its own, so the
 * answers about itself are made up here; the restart is recorded, not done, so the service keeps running.
 */
async function selfAnswers(
  page: Page,
  status: { running: string; installed: string | null; update: string | null },
) {
  const restarts: true[] = [];
  await page.route(/\/api\/self$/, (route) => route.fulfill({ json: status }));
  await page.route(/\/api\/self\/restart$/, (route) => {
    restarts.push(true);
    return route.fulfill({ status: 202, json: { restarting: true } });
  });
  return restarts;
}

const nav = (page: Page) => page.getByRole("navigation", { name: "Main" });

test("offers the update to a newer release of Imageladen", async ({ page }) => {
  await selfAnswers(page, { running: "v1.0.0", installed: "v1.0.0", update: "v1.1.0" });
  await page.goto(`/?token=${token}`);
  await expect(nav(page).getByRole("button", { name: "Update to v1.1.0" })).toBeVisible();
});

test("restarts into the installed version and says so", async ({ page }) => {
  const restarts = await selfAnswers(page, { running: "v1.0.0", installed: "v1.1.0", update: null });
  await page.goto(`/?token=${token}`);
  await nav(page).getByRole("button", { name: "Restart to use v1.1.0" }).click();
  await expect(nav(page).getByText("Imageladen restarts in a new window.")).toBeVisible();
  expect(restarts).toHaveLength(1);
});

test("shows only the version when the running one is the newest", async ({ page }) => {
  await page.goto(`/?token=${token}`);
  await expect(nav(page).getByText(/^Version \d+\.\d+\.\d+/)).toBeVisible();
  await expect(nav(page).getByRole("button", { name: /^(Update to|Restart to use)/ })).toHaveCount(0);
});

test("says so when the update of Imageladen fails in the background", async ({ page }) => {
  // The jobs read after a reconnect answer later than the event, with what was true before it
  await page.route(/\/api\/jobs$/, async (route) => {
    await new Promise((resolve) => setTimeout(resolve, 50));
    await route.fulfill({ json: [] });
  });
  await selfAnswers(page, { running: "v1.0.0", installed: "v1.0.0", update: "v1.1.0" });
  let requested = false;
  await page.route(/\/api\/installed\/imageladen\/update$/, (route) => {
    requested = true;
    return route.fulfill({ status: 202, json: { app: "imageladen", version: "v1.1.0" } });
  });
  // The events stream ends after each answer and the page reconnects; once the update is asked for, it fails
  await page.route(/\/api\/events\?/, (route) => {
    const failed = { phase: "error", app: "imageladen", code: "download_interrupted" };
    const event = requested ? `event: progress\ndata: ${JSON.stringify(failed)}\n\n` : "";
    return route.fulfill({ contentType: "text/event-stream", body: `retry: 100\n\n${event}` });
  });
  await page.goto(`/?token=${token}`);
  await nav(page).getByRole("button", { name: "Update to v1.1.0" }).click();
  const alert = nav(page).getByRole("alert");
  await expect(alert).toHaveText(/The download was interrupted/);
  // And it stays: an older answer does not take it away again
  const seen = await alert.evaluate(async (element) => {
    await new Promise((resolve) => setTimeout(resolve, 500));
    return element.isConnected;
  });
  expect(seen).toBe(true);
});
