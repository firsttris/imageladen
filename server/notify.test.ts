import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { type Context, createContext } from "./context.ts";
import { localeOf, notificationText, notify } from "./notify.ts";
import { writeSettings } from "./settings/index.ts";

describe("notifications", () => {
  it("speak the language of the settings when one is chosen", () => {
    const home = mkdtempSync(join(tmpdir(), "imageladen-home-"));
    const sent: string[][] = [];
    const run: Context["run"] = (command, args) => {
      sent.push([command, ...args]);
      return { ok: true, output: "", missing: false };
    };
    const ctx = createContext({ env: { HOME: home, LANG: "de_DE.UTF-8" }, run });
    notify(ctx, "notify_updated", { apps: "Bruno" });
    writeSettings(ctx.db, { language: "en" });
    notify(ctx, "notify_updated", { apps: "Bruno" });
    expect(sent.map((call) => call.at(-1))).toEqual(["Aktualisiert: Bruno", "Updated: Bruno"]);
  });

  it("speak the language of the session, English otherwise", () => {
    expect(localeOf({ LANG: "de_DE.UTF-8" })).toBe("de");
    expect(localeOf({ LC_ALL: "en_GB.UTF-8", LANG: "de_DE.UTF-8" })).toBe("en");
    expect(localeOf({ LC_MESSAGES: "de_AT" })).toBe("de");
    expect(localeOf({})).toBe("en");
    expect(notificationText("notify_updated", { apps: "Bruno, Kapitän" }, "de")).toBe(
      "Aktualisiert: Bruno, Kapitän",
    );
    expect(notificationText("notify_failed", { apps: "Bruno" }, "en")).toBe("Update failed: Bruno");
  });
});
