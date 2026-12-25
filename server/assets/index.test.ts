import { describe, expect, it } from "vitest";
import type { Release } from "../../shared/github.ts";
import { parseApiReleases } from "../github/releases.ts";
// Real answers of GitHub's "List releases" for 24 projects, fetched 2026-12-20 (three releases each, files other
// than packages left out)
import fixtures from "./fixtures/releases.json";
import { type Arch, archesOf, hostArch, pickAsset, pickRelease, variantOf } from "./index.ts";

const releasesOf = (repo: string): Release[] =>
  parseApiReleases(JSON.stringify((fixtures as Record<string, unknown>)[repo])) ?? [];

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

/**
 * The Linux files of Eglantine-Community/Eglantine as GitHub lists them (`v1.1.0` and `daily-20261221`, fetched
 * 2026-12-21); v1.2.0 is the same pattern one release later
 */
const eglantine = (tag: string, prerelease = false): Release => ({
  tag,
  name: tag,
  publishedAt: null,
  prerelease,
  notes: "",
  url: `https://github.com/Eglantine-Community/Eglantine/releases/tag/${tag}`,
  assets: ["linux-aarch64-pgo", "linux-aarch64", "linux-x86_64-pgo", "linux-x86_64"].flatMap((build) =>
    [".AppImage", ".AppImage.zsync", ".tar.gz"].map((ending) => ({
      name: `eglantine_${tag}_${build}${ending}`,
      size: 76093944,
      url: `https://example.invalid/${tag}/${build}${ending}`,
      digest: null,
    })),
  ),
});

describe("variants (Eglantine)", () => {
  const releases = [eglantine("daily-20261221", true), eglantine("v1.2.0"), eglantine("v1.1.0")];

  it("leaves two x86_64 builds of the newest stable release ambiguous, the daily pre-release aside", () => {
    expect(pickRelease(releases, { arch: "x86_64" })).toMatchObject({
      release: { tag: "v1.2.0" },
      pick: {
        code: "ambiguous_asset",
        candidates: [
          { name: "eglantine_v1.2.0_linux-x86_64-pgo.AppImage" },
          { name: "eglantine_v1.2.0_linux-x86_64.AppImage" },
        ],
      },
    });
  });

  it("takes the version out of the name, and only the version", () => {
    expect(variantOf("eglantine_v1.1.0_linux-x86_64-pgo.AppImage", "v1.1.0")).toBe(
      "eglantine_{version}_linux-x86_64-pgo.appimage",
    );
    expect(variantOf("eglantine_v1.1.0_linux-x86_64.AppImage", "1.1.0")).toBe(
      "eglantine_v{version}_linux-x86_64.appimage",
    );
    expect(variantOf("BambuStudio_ubuntu24.04-v02.09.02.65.AppImage", "v02.09.02.65")).not.toBe(
      variantOf("BambuStudio_ubuntu22.04-v02.09.02.65.AppImage", "v02.09.02.65"),
    );
    // A prefixed tag, whose files carry the version alone, and a build number beside the version
    expect(variantOf("App-1.2.3-x64.AppImage", "desktop-v1.2.3")).toBe("app-{version}-x64.appimage");
    expect(variantOf("app-v1.2.3-20261221-x64.AppImage", "app@v1.2.3")).toBe(
      "app-{version}-{stamp}-x64.appimage",
    );
    // Gear Lever renames the file it manages; nothing in that name tells the build
    expect(variantOf("eglantine.appimage", "v1.1.0")).toBe("eglantine.appimage");
  });

  it("settles the newer release with the variant of the file installed before", () => {
    for (const build of ["linux-x86_64", "linux-x86_64-pgo"]) {
      const variant = variantOf(`eglantine_v1.1.0_${build}.AppImage`, "v1.1.0");
      const result = pickRelease(releases, { arch: "x86_64", variant });
      expect(result && "pick" in result && result.pick.ok && result.pick.asset.name).toBe(
        `eglantine_v1.2.0_${build}.AppImage`,
      );
    }
  });

  it("asks again when the variant matches no file", () => {
    const [, newer] = releases;
    if (!newer) throw new Error("fixture missing");
    expect(pickAsset(newer, { arch: "x86_64", variant: "eglantine.appimage" })).toMatchObject({
      ok: false,
      code: "ambiguous_asset",
      candidates: [
        { name: "eglantine_v1.2.0_linux-x86_64-pgo.AppImage" },
        { name: "eglantine_v1.2.0_linux-x86_64.AppImage" },
      ],
    });
  });

  it("does not let a variant pick a file of another architecture", () => {
    const [, newer] = releases;
    if (!newer) throw new Error("fixture missing");
    const variant = "eglantine_{version}_linux-aarch64.appimage";
    expect(pickAsset(newer, { arch: "x86_64", variant })).toMatchObject({ code: "ambiguous_asset" });
    expect(pickAsset(newer, { arch: "aarch64", variant })).toMatchObject({
      ok: true,
      asset: { name: "eglantine_v1.2.0_linux-aarch64.AppImage" },
    });
  });
});

describe("variants inside longer numbers", () => {
  const build = (tag: string, ubuntu: string) => ({
    name: `App-${tag.replace(/^v/, "")}-ubuntu${ubuntu}-x86_64.AppImage`,
    size: 1,
    url: `https://example.invalid/${tag}/${ubuntu}`,
    digest: null,
  });
  const release = (tag: string): Release => ({
    tag,
    name: tag,
    publishedAt: null,
    prerelease: false,
    notes: "",
    url: `https://example.invalid/${tag}`,
    assets: [build(tag, "22.04"), build(tag, "24.04")],
  });

  it("does not take a later release's other build for the one chosen when the version is part of another number", () => {
    // The user chose the Ubuntu 22.04 build of v22.0; `22.0` is also the start of `22.04`
    const variant = variantOf("App-22.0-ubuntu22.04-x86_64.AppImage", "v22.0");
    const pick = pickAsset(release("v24.0"), { arch: "x86_64", variant });
    expect(pick.ok ? pick.asset.name : pick.code).toBe("App-24.0-ubuntu22.04-x86_64.AppImage");
  });
});
