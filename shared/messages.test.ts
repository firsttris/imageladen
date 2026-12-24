import { describe, expect, it } from "vitest";
import de from "../messages/de.json" with { type: "json" };
import en from "../messages/en.json" with { type: "json" };
import { errorCodes, genericErrors } from "./errors.ts";

/** Acceptance of step 6 (PLAN.md): every error case has a translated message */
describe("messages", () => {
  it("has the same keys in English and German", () => {
    expect(Object.keys(de).sort()).toEqual(Object.keys(en).sort());
  });

  it("has a text for every error code but the generic ones, in both languages", () => {
    const missing = errorCodes
      .filter((code) => !genericErrors.includes(code))
      .flatMap((code) => [en, de].filter((messages) => !(`error_${code}` in messages)).map(() => code));
    expect(missing).toEqual([]);
  });

  it("keeps the placeholders of a message in its translation", () => {
    // A message with a singular and a plural is an object; its variants count too
    const names = (text: unknown) =>
      [...JSON.stringify(text).matchAll(/\{(\w+)\}/g)].map((match) => match[1]).sort();
    const german: Record<string, unknown> = de;
    const differ = Object.entries(en).filter(
      ([key, text]) => JSON.stringify(names(text)) !== JSON.stringify(names(german[key] ?? "")),
    );
    expect(differ.map(([key]) => key)).toEqual([]);
  });
});
