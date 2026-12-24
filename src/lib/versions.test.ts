import { describe, expect, it } from "vitest";
import type { Release } from "../../shared/github.ts";
import type { InstalledApp } from "../../shared/installed.ts";
import { releasesSince, versionRows } from "./versions.ts";

const release = (tag: string, prerelease = false): Release => ({
  tag,
  name: tag,
  publishedAt: "2026-12-01T00:00:00Z",
  prerelease,
  notes: "",
  notesHtml: "",
  url: "",
  assets: [{ name: `a-${tag}.AppImage`, size: 5_000_000, url: "", digest: null }],
});

const app = (active: string, onDisk: string[]): InstalledApp => ({
  id: "a",
  name: "A",
  repo: "o/a",
  source: "catalog",
  activeVersion: active,
  mode: "auto",
  desktopFile: "",
  iconFiles: [],
  installedAt: "",
  updatedAt: "",
  latestVersion: null,
  checkedAt: null,
  assetChoice: null,
  sandbox: false,
  versions: onDisk.map((version) => ({
    version,
    file: "",
    asset: "",
    size: 7,
    digest: "",
    pinned: false,
    installedAt: "2026-01-01T00:00:00Z",
    activatedAt: null,
  })),
});

describe("versionRows", () => {
  it("marks the latest, the active, what is on disk and what is downloaded again, like the mockup", () => {
    const rows = versionRows(app("v2.2.0", ["v2.2.0", "v2.1.1"]), [
      release("v2.4.0-rc1", true),
      release("v2.3.0"),
      release("v2.2.0"),
      release("v2.1.1"),
      release("v2.1.0"),
    ]);
    expect(rows.map((row) => [row.version, row.note, row.action])).toEqual([
      ["v2.4.0-rc1", "download", "download"],
      ["v2.3.0", "latest", "install"],
      ["v2.2.0", "active", "none"],
      ["v2.1.1", "on_disk", "switch_back"],
      ["v2.1.0", "download", "download"],
    ]);
    expect(rows[1]?.size).toBe(5_000_000);
  });

  it("offers a newer version on disk as a switch and lists versions the releases no longer show", () => {
    const rows = versionRows(app("v1", ["v1", "v2", "v0"]), [release("v2"), release("v1")]);
    expect(rows.map((row) => [row.version, row.action])).toEqual([
      ["v2", "switch_to"],
      ["v1", "none"],
      ["v0", "switch_back"],
    ]);
  });

  it("lists only the versions on disk without releases", () => {
    expect(versionRows(app("v1", ["v1"])).map((row) => row.note)).toEqual(["active"]);
  });
});

describe("releasesSince", () => {
  const all = [release("v4-beta", true), release("v3"), release("v3-rc", true), release("v2"), release("v1")];
  const tags = (installed: string, latest: string) =>
    releasesSince(all, installed, latest).map((item) => item.tag);

  it("gives what lies between the installed version and the newest, without previews", () => {
    expect(tags("v1", "v3")).toEqual(["v3", "v2"]);
    expect(tags("2", "v3")).toEqual(["v3"]);
  });

  it("gives only the newest when the installed one is not in the list, and nothing without it", () => {
    expect(tags("v0.1", "v3")).toEqual(["v3"]);
    expect(tags("v1", "v9")).toEqual([]);
  });
});
