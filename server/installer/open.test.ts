import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { openApp } from "./open.ts";

describe("openApp", () => {
  it("survives a file that is gone", async () => {
    const missing = join(mkdtempSync(join(tmpdir(), "imageladen-open-")), "gone.AppImage");
    const uncaught: unknown[] = [];
    const record = (error: unknown) => uncaught.push(error);
    process.on("uncaughtException", record);
    try {
      expect(() => openApp(missing, {})).not.toThrow();
      await Bun.sleep(200);
    } finally {
      process.off("uncaughtException", record);
    }
    expect(uncaught).toEqual([]);
  });
});
