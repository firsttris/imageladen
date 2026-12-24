import { describe, expect, it } from "vitest";
import { localeFor, storedAppearance } from "./appearance.ts";

describe("language and colours", () => {
  it("take the chosen language, else the first of the browser's the interface speaks", () => {
    expect(localeFor("de", ["en-US"])).toBe("de");
    expect(localeFor("system", ["fr-FR", "de-AT", "en"])).toBe("de");
    expect(localeFor("system", ["fr"])).toBe("en");
    expect(localeFor("system", [])).toBe("en");
  });

  it("read the browser's copy, whatever it holds", () => {
    expect(storedAppearance('{"language":"de","theme":"dark"}')).toEqual({ language: "de", theme: "dark" });
    const system = { language: "system", theme: "system" };
    for (const text of [null, "", "null", "[]", '{"language":"xx","theme":4}'])
      expect(storedAppearance(text)).toEqual(system);
  });
});
