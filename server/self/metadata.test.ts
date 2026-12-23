import { spawnSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import pkg from "../../package.json" with { type: "json" };

/** The AppStream metadata in the AppImage (scripts/appimage.ts), which the AppImage catalog shows */
const root = (path: string) => fileURLToPath(new URL(`../../${path}`, import.meta.url));
const file = root("packaging/io.github.firsttris.imageladen.appdata.xml");
const xml = readFileSync(file, "utf8");
const validator = spawnSync("appstreamcli", ["--version"]).error === undefined;

describe("AppStream metadata", () => {
  it.skipIf(!validator)("passes appstreamcli validate", () => {
    const run = spawnSync("appstreamcli", ["validate", "--no-net", file], { encoding: "utf8" });
    expect(run.status, run.stdout + run.stderr).toBe(0);
  });

  it("names the desktop entry and the license of the package", () => {
    const desktop = xml.match(/<launchable type="desktop-id">(.+)<\/launchable>/)?.[1];
    expect(existsSync(root(`packaging/${desktop}`))).toBe(true);
    expect(xml).toContain(`<project_license>${pkg.license}</project_license>`);
  });

  it("shows screenshots that are in the repository", () => {
    const images = [...xml.matchAll(/<image>.+\/imageladen\/main\/(.+)<\/image>/g)].map((match) => match[1]);
    expect(images.length).toBeGreaterThan(0);
    expect(images.filter((path) => !existsSync(root(path ?? "")))).toEqual([]);
  });
});
