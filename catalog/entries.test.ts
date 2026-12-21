import { describe, expect, it } from "vitest";
import type { CatalogEntry } from "../shared/catalog.ts";
import { type Candidate, filterFeatured, nameVariants, toEntry } from "./entries.ts";
import type { RepoInfo } from "./github.ts";

const info: RepoInfo = {
  repo: "usebruno/bruno",
  name: "bruno",
  description: "API client",
  stars: 40000,
  license: "MIT",
  archived: false,
  defaultBranch: "main",
  readmePath: "readme.md",
  topics: ["api-client"],
  avatar: "https://avatars.example/u/1",
  lastRelease: "2026-12-16",
  hasAppImage: true,
  fetchedAt: "2026-12-20T00:00:00Z",
};

const candidate = (overrides: Partial<Candidate> = {}): Candidate => ({
  id: "bruno",
  summary: "Open-source API client",
  repo: "usebruno/bruno",
  info,
  hasAmIcon: true,
  ...overrides,
});

describe("toEntry", () => {
  it("combines AM, GitHub and the AM icon", () => {
    expect(toEntry(candidate())).toEqual({
      id: "bruno",
      name: "Bruno",
      summary: "Open-source API client",
      repo: "usebruno/bruno",
      category: "development",
      stars: 40000,
      license: "MIT",
      lastRelease: "2026-12-16",
      defaultBranch: "main",
      readmePath: "readme.md",
      icon: "icons/bruno.webp",
      topics: ["api-client"],
    });
  });

  it("takes name, category, icon and screenshot from AppImageHub", () => {
    const entry = toEntry(
      candidate({
        hasAmIcon: false,
        hub: {
          name: "Bruno App",
          desktopCategories: ["Network"],
          icon: "https://hub/i.png",
          screenshot: "https://hub/s.png",
        },
      }),
    );
    expect(entry).toMatchObject({
      name: "Bruno App",
      category: "internet",
      icon: "https://hub/i.png",
      screenshot: "https://hub/s.png",
    });
  });

  it("falls back to the avatar for the icon", () => {
    expect(toEntry(candidate({ hasAmIcon: false }))).toMatchObject({ icon: "https://avatars.example/u/1" });
  });

  it("applies overrides", () => {
    const entry = toEntry(candidate(), { category: "office", assetPattern: "linux_x86_64", name: "Bruno!" });
    expect(entry).toMatchObject({ category: "office", assetPattern: "linux_x86_64", name: "Bruno!" });
    expect(toEntry(candidate(), { blocked: true })).toEqual({ dropped: "blocked" });
  });

  it("drops gone repositories and those without an AppImage, marks archived ones", () => {
    expect(toEntry(candidate({ info: null }))).toEqual({ dropped: "repo_missing" });
    expect(toEntry(candidate({ info: { ...info, hasAppImage: false } }))).toEqual({ dropped: "no_appimage" });
    expect(toEntry(candidate({ info: { ...info, archived: true } }))).toMatchObject({ archived: true });
  });

  it("needs GitHub data unless offline", () => {
    expect(toEntry(candidate({ info: undefined }))).toEqual({ dropped: "no_github_data" });
    expect(toEntry(candidate({ info: undefined }), {}, true)).toMatchObject({
      name: "Bruno",
      stars: 0,
      category: "development",
    });
  });
});

describe("filterFeatured", () => {
  it("keeps only apps in the catalog", () => {
    const featured = {
      appOfTheWeek: { id: "gone", text: { en: "x" } },
      collections: [
        { id: "a", title: { en: "A" }, text: { en: "" }, apps: ["bruno", "gone"] },
        { id: "b", title: { en: "B" }, text: { en: "" }, apps: ["gone"] },
      ],
    };
    expect(filterFeatured(featured, new Set(["bruno"]))).toEqual({
      collections: [{ id: "a", title: { en: "A" }, text: { en: "" }, apps: ["bruno"] }],
    });
  });
});

describe("nameVariants", () => {
  const entry = (id: string, name: string, repo = "neovim/neovim") =>
    ({ id, name, repo }) as unknown as CatalogEntry;
  const names = (entries: CatalogEntry[]) => nameVariants(entries).map((one) => one.name);

  it("names the builds of one repository that share a name after their suffix", () => {
    expect(names([entry("nvim", "Neovim"), entry("nvim-nightly", "Neovim")])).toEqual([
      "Neovim",
      "Neovim (Nightly)",
    ]);
    expect(
      names([entry("affine", "AFFiNE"), entry("affine-beta", "AFFiNE"), entry("affine-canary", "AFFiNE")]),
    ).toEqual(["AFFiNE", "AFFiNE (Beta)", "AFFiNE (Canary)"]);
  });

  it("leaves names alone that already differ, or apps of other repositories", () => {
    expect(names([entry("nvim", "Neovim"), entry("nvim-nightly", "Neovim Nightly")])).toEqual([
      "Neovim",
      "Neovim Nightly",
    ]);
    expect(names([entry("nvim", "Neovim"), entry("nvim-qt", "Neovim", "equalsraf/neovim-qt")])).toEqual([
      "Neovim",
      "Neovim",
    ]);
  });

  it("tells apart builds with several suffixes", () => {
    const several = names([
      entry("nvim", "Neovim"),
      entry("nvim-nightly", "Neovim"),
      entry("nvim-dev", "Neovim"),
      entry("nvim-dev-nightly", "Neovim"),
    ]);
    expect(new Set(several).size).toBe(4);
  });

  it("tells apart builds whose base is not in the catalog", () => {
    expect(names([entry("affine-beta", "AFFiNE"), entry("affine-canary", "AFFiNE")])).toEqual([
      "AFFiNE (Beta)",
      "AFFiNE (Canary)",
    ]);
  });
});
