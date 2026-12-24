import { describe, expect, it } from "vitest";
import { formatNumber, formatRelative, formatSize, localized } from "./format.ts";

const now = Date.parse("2026-12-20T12:00:00Z");

describe("format", () => {
  it("groups numbers by language", () => {
    expect(formatNumber(38200, "en")).toBe("38,200");
    expect(formatNumber(38200, "de")).toBe("38.200");
  });

  it("gives sizes in megabytes, and in gigabytes from a thousand on", () => {
    // Which kind of space stands before the unit depends on the version of the locale data
    const size = (bytes: number, locale: "en" | "de") => formatSize(bytes, locale).replace(/\s/, " ");
    expect(size(1, "en")).toBe("1 MB");
    expect(size(312.2 * 1024 * 1024, "de")).toBe("313 MB");
    expect(size(1434 * 1024 * 1024, "de")).toBe("1,4 GB");
  });

  it("says how long ago a date was", () => {
    expect(formatRelative("2026-12-17", "en", now)).toBe("3 days ago");
    expect(formatRelative("2026-12-17", "de", now)).toBe("vor 3 Tagen");
    expect(formatRelative("2026-12-19T12:00:00Z", "en", now)).toBe("yesterday");
    expect(formatRelative("2025-11-01", "en", now)).toBe("last year");
    expect(formatRelative("someday", "en", now)).toBe("someday");
  });

  it("takes the text of the language, else English", () => {
    expect(localized({ en: "Hello", de: "Hallo" }, "de")).toBe("Hallo");
    expect(localized({ en: "Hello" }, "de")).toBe("Hello");
  });
});
