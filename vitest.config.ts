import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    include: ["{server,shared,catalog,src}/**/*.test.{ts,tsx}"],
    environment: "node",
  },
});
