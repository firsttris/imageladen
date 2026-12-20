import { describe, expect, it } from "vitest";
import { localeOf, notificationText } from "./notify.ts";

describe("notifications", () => {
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
