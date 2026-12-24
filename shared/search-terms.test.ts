import { describe, expect, it } from "vitest";
import { meantBy, slips, termOf, wordsOf } from "./search-terms.ts";

const known = ["obsidian", "firefox", "browser", "music", "code", "mode"].map((word, index) => ({
  word,
  apps: index + 1,
}));

describe("search terms", () => {
  it("splits a text into folded words", () => {
    expect(wordsOf("  Büro-Suite, 2D ")).toEqual(["buro", "suite", "2d"]);
  });

  it("counts a letter missing, added, another or two swapped as one slip", () => {
    expect(["obsidin", "obsidiann", "obsidoan", "obsidain"].map((word) => slips(word, "obsidian"))).toEqual([
      1, 1, 1, 1,
    ]);
    expect(slips("", "abc")).toBe(3);
  });

  it("finds the word a mistyped one means, and none for a short or unlike one", () => {
    expect(meantBy("obsidain", known)).toBe("obsidian");
    expect(meantBy("fierfox", known)).toBe("firefox");
    // Two are one slip away: the one in more apps
    expect(meantBy("xode", known)).toBe("mode");
    expect(meantBy("cde", known)).toBeUndefined();
    expect(meantBy("krankenwagen", known)).toBeUndefined();
  });

  it("knows what German words are called in the catalog", () => {
    expect(termOf("bildbearbeitung")).toEqual([
      ["bildbearbeitung"],
      ["image", "editor"],
      ["photo", "editor"],
    ]);
    expect(termOf("api")).toEqual([["api"]]);
  });
});
