import { expect, test } from "@playwright/test";
import { token } from "../playwright.config.ts";

// The settings page (PLAN.md, "Part 4: Interface" 8). Other specs run at the same time against the same
// service, so this one changes only what they do not depend on: the token and notifications. The daily
// check would call the runner's systemctl and is covered by the tests of the command line.

test("store a GitHub token without ever showing it, and switch notifications off and on", async ({
  page,
}) => {
  await page.goto(`/installed?token=${token}`);
  await page
    .getByRole("navigation", { name: "Main navigation" })
    .getByRole("link", { name: "Settings" })
    .click();
  await expect(page.getByRole("heading", { name: "Settings", level: 1 })).toBeVisible();

  const field = page.getByLabel("GitHub token");
  await field.fill("ghp_e2e_secret");
  await page.getByRole("button", { name: "Save" }).first().click();
  await expect(page.getByText("A token is stored.")).toBeVisible();
  await expect(field).toHaveValue("");
  expect(await page.content()).not.toContain("ghp_e2e_secret");
  await page.getByRole("button", { name: "Remove token" }).click();
  await expect(page.getByText("A token is stored.")).toBeHidden();

  const notifications = page.getByRole("checkbox", { name: "Notify me after the daily check" });
  await expect(notifications).toBeChecked();
  await notifications.uncheck();
  await page.reload();
  await expect(notifications).not.toBeChecked();
  await notifications.check();
  await expect(notifications).toBeChecked();
});
