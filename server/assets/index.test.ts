import { describe, expect, it } from "vitest";
import type { Release } from "../../shared/github.ts";
import { openDatabase } from "../db/client.ts";
import { createGithubContext } from "../github/context.ts";
import { parseApiReleases } from "../github/releases.ts";
// Real answers of GitHub's "List releases" for 24 projects, fetched 2026-12-20 (three releases each, files other
// than packages left out)
import fixtures from "./fixtures/releases.json";
import { type Arch, archesOf, hostArch, pickAsset, pickRelease } from "./index.ts";

const gh = createGithubContext(openDatabase(":memory:"), {});
const releasesOf = (repo: string): Release[] =>
  parseApiReleases(gh, repo, JSON.stringify((fixtures as Record<string, unknown>)[repo])) ?? [];

const picked = (repo: string, arch: Arch) => {
  const result = pickRelease(releasesOf(repo), { arch });
  if (!result || !("pick" in result)) return "none";
  const { pick, release } = result;
  if (pick.ok) return `${release.tag} ${pick.asset.name}`;
  return pick.code === "ambiguous_asset" ? `ambiguous ${pick.candidates.length}` : pick.code;
};

describe("pickRelease on real releases", () => {
  it.each([
    ["usebruno/bruno", "x86_64", "v4.4.0 bruno_4.4.0_x86_64_linux.AppImage"],
    ["usebruno/bruno", "aarch64", "v4.4.0 bruno_4.4.0_arm64_linux.AppImage"],
    ["obsidianmd/obsidian-releases", "x86_64", "v1.15.1 Obsidian-1.15.1.AppImage"],
    ["obsidianmd/obsidian-releases", "aarch64", "v1.15.1 Obsidian-1.15.1-arm64.AppImage"],
    ["laurent22/joplin", "x86_64", "v3.7.24 Joplin-3.7.24.AppImage"],
    ["laurent22/joplin", "aarch64", "no_matching_asset"],
    ["FreeCAD/FreeCAD", "x86_64", "26.3 FreeCAD_26.3-Linux-x86_64.AppImage"],
    ["SoftFever/OrcaSlicer", "x86_64", "v2.5.4 OrcaSlicer_Linux_AppImage_Ubuntu2404_V2.5.4.AppImage"],
    [
      "SoftFever/OrcaSlicer",
      "aarch64",
      "v2.5.4 OrcaSlicer_Linux_AppImage_Ubuntu2404_aarch64_V2.5.4.AppImage",
    ],
    ["Heroic-Games-Launcher/HeroicGamesLauncher", "x86_64", "none"],
    ["prusa3d/PrusaSlicer", "x86_64", "no_matching_asset"],
    ["Ultimaker/Cura", "x86_64", "5.14.1 UltiMaker-Cura-5.14.1-linux-X64.AppImage"],
    ["bambulab/BambuStudio", "x86_64", "ambiguous 2"],
    ["janhq/jan", "x86_64", "v0.8.8 Jan_0.8.8_amd64.AppImage"],
    ["CherryHQ/cherry-studio", "x86_64", "v2.2.9 Cherry-Studio-2.2.9-linux-x64.AppImage"],
    ["zen-browser/desktop", "x86_64", "1.27.1b zen-x86_64.AppImage"],
    ["musescore/MuseScore", "aarch64", "v4.7.8 MuseScore-Studio-4.7.8.261202124-aarch64.AppImage"],
    ["audacity/audacity", "x86_64", "Audacity-4.0.2 audacity-linux-4.0.2-x86_64.AppImage"],
    ["mountain-loop/yaak", "x86_64", "v2026.9.1 yaak_2026.9.1_amd64.AppImage"],
    ["Kong/insomnia", "x86_64", "core@13.5.0 Insomnia.Core-13.5.0.AppImage"],
    ["mockoon/mockoon", "aarch64", "v9.11.0 mockoon-9.11.0.arm64.AppImage"],
    ["localsend/localsend", "x86_64", "v1.19.1 LocalSend-1.19.1-linux-x86-64.AppImage"],
    ["balena-io/etcher", "x86_64", "no_matching_asset"],
    ["upscayl/upscayl", "x86_64", "v2.15.0 upscayl-2.15.0-linux.AppImage"],
    ["upscayl/upscayl", "aarch64", "no_matching_asset"],
    ["nextcloud-releases/desktop", "x86_64", "v34.0.8 Nextcloud-34.0.8-x86_64.AppImage"],
  ] as const)("%s on %s", (repo, arch, expected) => {
    expect(picked(repo, arch)).toBe(expected);
  });

  it("skips pre-releases, takes a version with or without v, and reports one it does not know", () => {
    const releases = releasesOf("musescore/MuseScore");
    expect(releases.some((release) => release.prerelease)).toBe(false);
    const heroic = releasesOf("Heroic-Games-Launcher/HeroicGamesLauncher");
    const tag = heroic[0]?.tag ?? "";
    expect(pickRelease(heroic, { arch: "x86_64", version: tag.replace(/^v/, "") })).toMatchObject({
      release: { tag },
      pick: { ok: true },
    });
    expect(pickRelease(heroic, { version: "9.9.9" })).toEqual({
      ok: false,
      code: "version_not_found",
      version: "9.9.9",
    });
  });
});

describe("pickAsset", () => {
  const [bambu] = releasesOf("bambulab/BambuStudio");
  if (!bambu) throw new Error("fixture missing");

  it("settles an ambiguous release with the catalog's pattern or the exact name", () => {
    expect(pickAsset(bambu, { arch: "x86_64", pattern: "ubuntu24" })).toMatchObject({
      ok: true,
      asset: { name: expect.stringContaining("ubuntu24.04") },
    });
    const name = bambu.assets.find((asset) => asset.name.includes("ubuntu22"))?.name;
    expect(pickAsset(bambu, { name })).toMatchObject({ ok: true, asset: { name } });
    expect(pickAsset(bambu, { name: "nope.AppImage" })).toMatchObject({
      ok: false,
      code: "no_matching_asset",
    });
  });

  it("ignores a broken pattern instead of failing", () => {
    expect(pickAsset(bambu, { arch: "x86_64", pattern: "(" })).toMatchObject({ code: "ambiguous_asset" });
  });

  it("keeps the digest GitHub sends", () => {
    const [bruno] = releasesOf("usebruno/bruno");
    const pick = bruno && pickAsset(bruno, { arch: "x86_64" });
    expect(pick?.ok && pick.asset.digest).toMatch(/^sha256:[0-9a-f]{64}$/);
  });
});

describe("architectures", () => {
  it.each([
    ["zen-x86_64.AppImage", ["x86_64"]],
    ["LocalSend-1.19.1-linux-x86-64.AppImage", ["x86_64"]],
    ["UltiMaker-Cura-5.14.1-linux-X64.AppImage", ["x86_64"]],
    ["bruno_4.4.0_arm64_linux.AppImage", ["aarch64"]],
    ["mockoon-9.11.0.arm64.AppImage", ["aarch64"]],
    ["Obsidian-1.15.1.AppImage", []],
    ["BambuStudio_ubuntu24.04-v02.09.AppImage", []],
  ])("%s", (name, arches) => {
    expect(archesOf(name)).toEqual(arches);
  });

  it("maps Node's names", () => {
    expect(hostArch("x64")).toBe("x86_64");
    expect(hostArch("arm64")).toBe("aarch64");
    expect(hostArch("riscv64")).toBeUndefined();
  });
});
