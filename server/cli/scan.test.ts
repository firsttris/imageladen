import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, symlinkSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { describe, expect, it } from "vitest";
import { elfAppImage } from "../appimage/testing.ts";
import { apiRelease } from "../github/testing.ts";
import { fakeAppImage, pngHeader, sha256Of } from "../installer/testing.ts";
import { appImage, binary, ownBuild, setup } from "./testing.ts";

/*
 * Acceptance of step 5 (PLAN.md): a repository outside the catalog is added and updated, and AppImages already
 * on disk are found and adopted, with and without a repository. Temporary HOME, GitHub replaced by a fake.
 */

const NOTES = "https://api.github.com/repos/matrose/logbuch/releases?per_page=20";
const notesRelease = (tag: string) =>
  apiRelease(tag, {
    assets: [
      {
        name: `Logbuch-${tag}-x86_64.AppImage`,
        size: appImage.length,
        browser_download_url: `https://github.com/matrose/logbuch/releases/download/${tag}/n.AppImage`,
        digest: sha256Of(appImage),
      },
    ],
  });

function withNotes() {
  const context = setup({
    [NOTES]: { body: JSON.stringify([notesRelease("v0.9.2"), notesRelease("v0.9.1")]) },
    "https://github.com/matrose/logbuch/releases/download/v0.9.2/n.AppImage": binary(appImage),
    "https://github.com/matrose/logbuch/releases/download/v0.9.1/n.AppImage": binary(appImage),
  });
  const downloads = join(context.home, "Downloads");
  mkdirSync(downloads, { recursive: true });
  const put = (name: string, data: Uint8Array) => {
    writeFileSync(join(downloads, name), data, { mode: 0o755 });
    return join(downloads, name);
  };
  return { ...context, put };
}

const validator = spawnSync("desktop-file-validate", ["--help"]).error === undefined;

describe("a repository outside the catalog", () => {
  it("is added by its link and updated like a catalog app", async () => {
    const { run, json } = withNotes();
    expect(await run("install", "https://github.com/matrose/logbuch", "--version", "v0.9.1", "--json")).toBe(
      0,
    );
    expect(json()).toMatchObject({ id: "logbuch", source: "github", repo: "matrose/logbuch" });
    expect(await run("update", "logbuch", "--json")).toBe(0);
    expect(json()).toMatchObject({ from: "v0.9.1", to: "v0.9.2" });
  });
});

describe("laden scan and adopt", () => {
  it("names the folders it looks in", async () => {
    const { run, out } = withNotes();
    expect(await run("scan", "--help")).toBe(0);
    expect(out.join("\n")).toContain("~/AppImages, ~/Downloads and the folders you added");
  });

  it("finds a downloaded catalog app, adopts it under its catalog id and updates it", async () => {
    const { run, json, put, home } = withNotes();
    const file = put("Kapitaen-v1.1.0-x86_64.AppImage", ownBuild);
    expect(await run("scan", "--json")).toBe(0);
    expect(json()).toMatchObject([
      { path: file, app: { id: "kapitaen" }, repo: "seefahrt/kapitaen", version: "1.1.0", updateInfo: null },
    ]);

    expect(await run("adopt", file, "--dry-run", "--json")).toBe(0);
    expect(json()).toMatchObject({ dryRun: true, id: "kapitaen", source: "catalog", version: "1.1.0" });
    expect(existsSync(file)).toBe(true);

    expect(await run("adopt", file, "--json")).toBe(0);
    const target = join(home, "Applications", "kapitaen", "1.1.0.AppImage");
    expect(json()).toMatchObject({
      id: "kapitaen",
      source: "catalog",
      activeVersion: "1.1.0",
      versions: [{ file: target, asset: "Kapitaen-v1.1.0-x86_64.AppImage", digest: sha256Of(ownBuild) }],
    });
    expect([existsSync(file), existsSync(target)]).toEqual([false, true]);
    const desktop = json().desktopFile;
    if (validator || process.env.CI)
      expect(spawnSync("desktop-file-validate", [desktop], { encoding: "utf8" }).stdout).toBe("");
    expect(await run("scan", "--json")).toBe(0);
    expect(json()).toEqual([]);

    expect(await run("update", "kapitaen", "--json")).toBe(0);
    expect(json()).toMatchObject({ from: "1.1.0", to: "v1.2.0" });
    expect(existsSync(target)).toBe(true);
  });

  it("takes the repository from the update information and updates a file without a version", async () => {
    const { run, json, put } = withNotes();
    const file = put(
      "notes.AppImage",
      elfAppImage("gh-releases-zsync|matrose|logbuch|latest|Logbuch-*x86_64.AppImage.zsync"),
    );
    expect(await run("scan", "--json")).toBe(0);
    expect(json()).toMatchObject([{ path: file, repo: "matrose/logbuch", app: null, version: null }]);
    expect(await run("adopt", file, "--json")).toBe(0);
    expect(json()).toMatchObject({ id: "logbuch", source: "github", activeVersion: "unknown" });
    expect(await run("update", "--check", "--json")).toBe(0);
    expect(json()).toMatchObject([{ app: "logbuch", latest: "v0.9.2", available: true }]);
  });

  it("adopts a file without a repository as a local app that gets no updates", async () => {
    const { run, json, put, calls } = withNotes();
    const tool = fakeAppImage({
      files: {
        "tool.desktop":
          "[Desktop Entry]\nType=Application\nName=Tool\nExec=AppRun\nIcon=tool\nX-AppImage-Version=3.0\n",
        "tool.png": pngHeader(64),
      },
    });
    const file = put("my-tool.AppImage", tool);
    expect(await run("adopt", file, "--json")).toBe(0);
    expect(json()).toMatchObject({
      id: "my-tool",
      // The name the AppImage's own entry gives wins over one made from the file name
      name: "Tool",
      source: "local",
      repo: "",
      activeVersion: "3.0",
    });
    const before = calls.length;
    expect(await run("update", "--check", "--json")).toBe(0);
    expect(json()).toMatchObject([{ app: "my-tool", latest: null, available: false }]);
    expect(calls.length).toBe(before);
    expect(await run("version", "my-tool", "2.0", "--json")).toBe(3);
    expect(json().error.code).toBe("version_not_on_disk");
  });

  it("ends with the right codes", async () => {
    const { run, json, put } = withNotes();
    expect(await run("adopt", "/nonexistent/x.AppImage", "--json")).toBe(3);
    expect(await run("adopt", put("notes.txt", new TextEncoder().encode("hello")), "--json")).toBe(1);
    expect(json().error.code).toBe("not_appimage");
    expect(await run("adopt", put("a.AppImage", appImage), "--repo", "not a repo", "--json")).toBe(2);
    const twin = put("Kapitaen-v1.2.0-x86_64.AppImage", appImage);
    expect(await run("install", "kapitaen")).toBe(0);
    expect(await run("adopt", twin, "--version", "v1.2.0", "--json")).toBe(1);
    expect(json().error.code).toBe("already_installed");
    expect(existsSync(twin)).toBe(true);
    expect(await run("adopt")).toBe(2);
  });
});

describe("laden adopt with untrusted names", () => {
  it("keeps a file whose update information names .. inside ~/Applications", async () => {
    const { run, json, put, home } = withNotes();
    const file = put("evil.AppImage", elfAppImage("gh-releases-zsync|..|..|latest|x.zsync"));
    await run("adopt", file, "--json");
    const target = json().versions?.[0]?.file ?? "";
    expect(dirname(dirname(target))).toBe(join(home, "Applications"));
  });

  it("refuses an --id that is not a plain name", async () => {
    const { run, json, put } = withNotes();
    const file = put("tool-1.0.AppImage", appImage);
    expect(await run("adopt", file, "--id", "../../escape", "--dry-run", "--json")).toBe(2);
    expect(json().error.code).toBe("invalid_input");
  });
});

describe("laden adopt with a repository that differs from the name", () => {
  it("keeps the repository of the update information over the catalog app the name matches", async () => {
    const { run, json, put } = withNotes();
    const file = put(
      "Kapitaen-v1.1.0-x86_64.AppImage",
      elfAppImage("gh-releases-zsync|matrose|logbuch|latest|Logbuch-*x86_64.AppImage.zsync"),
    );
    expect(await run("adopt", file, "--dry-run", "--json")).toBe(0);
    expect(json()).toMatchObject({ repo: "matrose/logbuch", source: "github" });
  });

  it("keeps the repository given with --repo over the catalog app the name matches", async () => {
    const { run, json, put } = withNotes();
    const file = put("Kapitaen-v1.1.0-x86_64.AppImage", appImage);
    expect(await run("adopt", file, "--repo", "matrose/logbuch", "--dry-run", "--json")).toBe(0);
    expect(json()).toMatchObject({ repo: "matrose/logbuch", source: "github" });
  });

  it("lists a file once when two scan folders are one folder under two paths, as /home on Fedora Atomic", async () => {
    const { run, json, put, home } = withNotes();
    // /home is a link to /var/home there: the same Downloads under both names
    const alias = `${home}-alias`;
    symlinkSync(home, alias);
    put("Kapitaen-v1.1.0-x86_64.AppImage", ownBuild);
    expect(await run("settings", "set", "scan-folders", `${alias}/Downloads:${home}/Downloads`)).toBe(0);
    expect(await run("scan", "--json")).toBe(0);
    expect(json().map((item: { name: string }) => item.name)).toEqual(["Kapitaen-v1.1.0-x86_64.AppImage"]);
  });

  it("does not offer an adopted file again under the other name of its folder", async () => {
    const { run, json, put, home } = withNotes();
    const alias = `${home}-alias`;
    symlinkSync(home, alias);
    const file = put("Kapitaen-v1.1.0-x86_64.AppImage", ownBuild);
    expect(await run("adopt", file, "--json")).toBe(0);
    // The adopted file lives in ~/Applications; scanning that folder by its other name must not find it
    expect(await run("settings", "set", "scan-folders", `${alias}/Applications/kapitaen`)).toBe(0);
    expect(await run("scan", "--json")).toBe(0);
    expect(json()).toEqual([]);
  });
});
