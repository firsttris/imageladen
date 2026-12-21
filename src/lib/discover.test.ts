import { describe, expect, it } from "vitest";
import type { CatalogEntry } from "../../shared/catalog.ts";
import { heroPicture, onePerRepo } from "./discover.ts";

const entry = (id: string, repo: string, screenshot?: string) =>
  ({ id, repo, ...(screenshot ? { screenshot } : {}) }) as unknown as CatalogEntry;

describe("onePerRepo", () => {
  it("keeps the first build of each repository, whatever the case of its name, up to the count", () => {
    const entries = [
      entry("nvim", "neovim/neovim"),
      entry("nvim-nightly", "Neovim/Neovim"),
      entry("orca", "stablyai/orca"),
      entry("bruno", "usebruno/bruno"),
    ];
    expect(onePerRepo(entries, 2).map((one) => one.id)).toEqual(["nvim", "orca"]);
    expect(onePerRepo(entries, 9).map((one) => one.id)).toEqual(["nvim", "orca", "bruno"]);
  });
});

describe("heroPicture", () => {
  it("takes the README's first picture, then the catalog's screenshot", () => {
    expect(heroPicture([{ src: "a.png" }, { src: "b.png" }], entry("x", "o/x", "c.png"))).toBe("a.png");
    expect(heroPicture([], entry("x", "o/x", "c.png"))).toBe("c.png");
    expect(heroPicture([], entry("x", "o/x"))).toBeUndefined();
  });
});
