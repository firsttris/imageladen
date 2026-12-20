import { defineConfig, devices } from "@playwright/test";

// The service with the built interface and a fixed token, on a port no running instance uses
const port = 47899;
export const token = "e2e-token";

export default defineConfig({
  testDir: "e2e",
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  reporter: process.env.CI ? "github" : "list",
  use: { baseURL: `http://127.0.0.1:${port}`, trace: "off" },
  projects: [
    {
      name: "chromium",
      use: {
        ...devices["Desktop Chrome"],
        // Only where the browser of this Playwright version is not installed (CI uses the Playwright image)
        launchOptions: { executablePath: process.env.PLAYWRIGHT_CHROMIUM_PATH || undefined },
      },
    },
  ],
  webServer: {
    command: `bun server/main.ts serve --port ${port} --token ${token} --no-exit`,
    url: `http://127.0.0.1:${port}/healthz`,
    reuseExistingServer: false,
    env: { HOME: `${import.meta.dirname}/test-results/e2e-home` },
  },
});
