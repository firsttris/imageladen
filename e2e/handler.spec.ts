import { expect, type Page, test } from "@playwright/test";
import { token } from "../playwright.config.ts";

/**
 * The hint on Discover that asks once whether AppImage files open with Imageladen. The e2e service has no start
 * menu entry of its own (openAppImages is null), so the settings answer is changed to say it is set up but off.
 */
async function setUpButOff(page: Page) {
  const puts: unknown[] = [];
  await page.route(/\/api\/settings/, async (route) => {
    if (route.request().method() === "PUT") {
      puts.push(route.request().postDataJSON());
      const response = await route.fetch({ method: "GET" });
      return route.fulfill({ response, json: { ...(await response.json()), openAppImages: true } });
    }
    const response = await route.fetch();
    return route.fulfill({ response, json: { ...(await response.json()), openAppImages: false } });
  });
  return puts;
}

const hint = (page: Page) => page.getByRole("region", { name: "Open AppImages with Imageladen" });

test("the hint turns opening AppImages on and does not ask again", async ({ page }) => {
  const puts = await setUpButOff(page);
  await page.goto(`/?token=${token}`);
  await hint(page).getByRole("button", { name: "Turn on" }).click();
  await expect(hint(page)).toBeHidden();
  expect(puts).toEqual([{ openAppImages: true }]);
  await page.reload();
  await expect(page.getByRole("tablist")).toBeVisible();
  await expect(hint(page)).toBeHidden();
});

test("Not now closes the hint for good, and the settings keep the switch", async ({ page }) => {
  await setUpButOff(page);
  await page.goto(`/?token=${token}`);
  await hint(page).getByRole("button", { name: "Not now" }).click();
  await expect(hint(page)).toBeHidden();
  await page.reload();
  await expect(page.getByRole("tablist")).toBeVisible();
  await expect(hint(page)).toBeHidden();
  await page.goto(`/settings?token=${token}`);
  await expect(page.getByRole("checkbox", { name: "Open AppImages with Imageladen" })).not.toBeChecked();
});

test("no hint and no switch while Imageladen is not set up", async ({ page }) => {
  await page.goto(`/?token=${token}`);
  await expect(page.getByRole("tablist")).toBeVisible();
  await expect(hint(page)).toBeHidden();
  await page.goto(`/settings?token=${token}`);
  await expect(page.getByRole("heading", { name: "Window" })).toBeVisible();
  await expect(page.getByRole("checkbox", { name: "Open AppImages with Imageladen" })).toHaveCount(0);
});
