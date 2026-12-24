import { describe, expect, it } from "vitest";
import type { InstalledApp } from "../../shared/installed.ts";
import { isNewer, keptVersions, variantFor } from "./index.ts";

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
  assetChoice: null,
  sandbox: false,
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

describe("variantFor", () => {
  it("takes the remembered choice before the installed file's name", () => {
    const installed = app("v1.1.0", [
      { ...version("v1.1.0", null), asset: "eglantine_v1.1.0_linux-x86_64.AppImage" },
    ]);
    expect(variantFor(installed)).toBe("eglantine_{version}_linux-x86_64.appimage");
    expect(variantFor({ ...installed, assetChoice: "eglantine_{version}_linux-x86_64-pgo.appimage" })).toBe(
      "eglantine_{version}_linux-x86_64-pgo.appimage",
    );
  });
  it("keeps the name of a file adopted without the version in it", () => {
    const adopted = app("v1.1.0", [{ ...version("v1.1.0", null), asset: "eglantine.appimage" }]);
    expect(variantFor(adopted)).toBe("eglantine.appimage");
  });
});
