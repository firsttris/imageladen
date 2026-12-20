import { describe, expect, it } from "vitest";
import type { InstalledApp } from "../../shared/installed.ts";
import { assetPatternOf, isNewer, keptVersions } from "./index.ts";

const version = (tag: string, activatedAt: string | null, pinned = false) => ({
  version: tag,
  file: `/a/${tag}.AppImage`,
  asset: `A-${tag}.AppImage`,
  size: 1,
  digest: "sha256:0",
  pinned,
  installedAt: "2026-01-01T00:00:00.000Z",
  activatedAt,
});

const app = (active: string, versions: ReturnType<typeof version>[]): InstalledApp => ({
  id: "a",
  name: "A",
  repo: "o/a",
  source: "catalog",
  activeVersion: active,
  mode: "auto",
  desktopFile: "/d",
  iconFiles: [],
  installedAt: "2026-01-01T00:00:00.000Z",
  updatedAt: "2026-01-01T00:00:00.000Z",
  latestVersion: null,
  checkedAt: null,
  versions,
});

describe("isNewer", () => {
  const tags = ["v3", "v2-rc", "v2", "v1"];
  it("goes by the order of the releases", () => {
    expect(isNewer(tags, "v3", "v1")).toBe(true);
    expect(isNewer(tags, "v2", "v2-rc")).toBe(false);
    expect(isNewer(tags, "v3", "3")).toBe(false);
    expect(isNewer(tags, null, "v1")).toBe(false);
  });
  it("counts a version missing from the list as older", () => {
    expect(isNewer(tags, "v1", "v0.9")).toBe(true);
  });
});

describe("keptVersions", () => {
  it("keeps the active, the one activated last before it and the pinned one", () => {
    const kept = keptVersions(
      app("v4", [
        version("v4", "2026-04-01T00:00:00.000Z"),
        version("v3", "2026-02-01T00:00:00.000Z"),
        version("v2", "2026-03-01T00:00:00.000Z"),
        version("v1", "2026-01-01T00:00:00.000Z", true),
        version("v0", null),
      ]),
    );
    expect([...kept].sort()).toEqual(["v1", "v2", "v4"]);
  });
});

describe("assetPatternOf", () => {
  it("replaces the version in the installed file name", () => {
    const pattern = assetPatternOf("BambuStudio_ubuntu24.04-v02.09.02.65.AppImage", "v02.09.02.65");
    expect(new RegExp(pattern ?? "").test("BambuStudio_ubuntu24.04-v02.10.00.11.AppImage")).toBe(true);
    expect(new RegExp(pattern ?? "").test("BambuStudio_ubuntu22.04-v02.10.00.11.AppImage")).toBe(false);
    expect(assetPatternOf("Kapitaen-1.2.0-x86_64.AppImage", "v1.2.0")).toBe(
      "^Kapitaen-.+-x86_64\\.AppImage$",
    );
  });
  it("gives nothing when the name does not carry the version", () => {
    expect(assetPatternOf("app-latest.AppImage", "v1.0")).toBeUndefined();
  });
});
