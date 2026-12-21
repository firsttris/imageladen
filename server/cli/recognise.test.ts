import { existsSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { apiRelease } from "../github/testing.ts";
import spartanport from "../installer/fixtures/spartanport.json" with { type: "json" };
import { fakeAppImage, pngHeader, sha256Of } from "../installer/testing.ts";
import { appImage, binary, DOWNLOAD, ownBuild, RELEASES, release, setup } from "./testing.ts";

/*
 * Recognising an adopted AppImage by its SHA-256 (PLAN.md, "Recognising an AppImage by its digest"), along the
 * user's real case of 2026-12-21: God of War III adopted from Gear Lever's folder without a repository, then
 * FelipePrado0/SpartanPort added from GitHub. The releases are the real ones (tags, names, the second page); the
 * digests of the two files the test downloads or adopts are the test files' own.
 */

const REPO = "FelipePrado0/SpartanPort";
const PAGE = `https://api.github.com/repos/${REPO}/releases?per_page=20`;
const download = (tag: string, name: string) => `https://github.com/${REPO}/releases/download/${tag}/${name}`;

/** The AppImage the user had: no update information, no version in its name or its entry */
const gow3 = fakeAppImage({
  files: {
    "gow3.desktop":
      "[Desktop Entry]\nType=Application\nName=God of War III Remastered\nExec=AppRun\nIcon=gow3\n",
    "gow3.png": pngHeader(64),
  },
});

/** The real releases, with the test files' digests for windows-v2.4.1 (gow3) and windows-v3.3.0 (the newest) */
const digestOf = (tag: string, digest: string) =>
  tag === "windows-v2.4.1" ? sha256Of(gow3) : tag === "windows-v3.3.0" ? sha256Of(appImage) : digest;

const pageJson = (from: number, to: number) =>
  JSON.stringify(
    spartanport.slice(from, to).map((item) =>
      apiRelease(item.tag, {
        prerelease: item.prerelease,
        assets: item.assets.map((asset) => ({
          name: asset.name,
          size: appImage.length,
          browser_download_url: download(item.tag, asset.name),
          digest: digestOf(item.tag, asset.digest),
        })),
      }),
    ),
  );

/** A build of Eglantine whose own entry names it */
const eglantine = fakeAppImage({
  files: { "eglantine.desktop": "[Desktop Entry]\nType=Application\nName=Eglantine\nExec=AppRun\n" },
});

function withSpartanPort() {
  const context = setup({
    [PAGE]: { body: pageJson(0, 20) },
    [`${PAGE}&page=2`]: { body: pageJson(20, 40) },
    [download("windows-v3.3.0", "spartanport-x86_64.AppImage")]: binary(appImage),
  });
  const gearLever = join(context.home, "AppImages");
  mkdirSync(gearLever, { recursive: true });
  const put = (name: string, data: Uint8Array) => {
    writeFileSync(join(gearLever, name), data, { mode: 0o755 });
    return join(gearLever, name);
  };
  return { ...context, put };
}

describe("installing a repository whose release is adopted already", () => {
  it("updates the adopted app instead of installing a second one, keeping its file as the old version", async () => {
    const { run, json, put, home, calls, out } = withSpartanPort();
    expect(await run("adopt", put("god_of_war_iii_remastered.appimage", gow3), "--json")).toBe(0);
    expect(json()).toMatchObject({
      id: "god-of-war-iii-remastered",
      source: "local",
      activeVersion: "unknown",
    });
    const old = json().versions[0].file;

    expect(await run("install", `https://github.com/${REPO}`, "--json")).toBe(0);
    const app = json();
    expect(app).toMatchObject({
      id: "god-of-war-iii-remastered",
      name: "God of War III Remastered",
      repo: REPO,
      source: "github",
      activeVersion: "windows-v3.3.0",
      recognised: { app: "god-of-war-iii-remastered", version: "unknown", tag: "windows-v2.4.1" },
    });
    expect(app.versions.map((version: { version: string }) => version.version).toSorted()).toEqual([
      "windows-v2.4.1",
      "windows-v3.3.0",
    ]);
    expect(existsSync(old)).toBe(true);
    expect(app.versions.find((v: { version: string }) => v.version === "windows-v3.3.0").file).toBe(
      join(home, "Applications", "god-of-war-iii-remastered", "windows-v3.3.0.AppImage"),
    );
    expect(await run("list", "--json")).toBe(0);
    expect(json()).toHaveLength(1);
    // The first page from the install flow, the second for the digest, nothing more
    expect(calls.filter((call) => call.url.startsWith(PAGE))).toHaveLength(2);

    expect(await run("install", REPO)).toBe(0);
    expect(out.at(-1)).not.toContain("SHA-256");
    expect(await run("version", "god-of-war-iii-remastered", "windows-v2.4.1", "--json")).toBe(0);
    expect(json().app).toMatchObject({ activeVersion: "windows-v2.4.1" });
  });

  it("says so in a dry run and in its text", async () => {
    const { run, json, put, out } = withSpartanPort();
    await run("adopt", put("god_of_war_iii_remastered.appimage", gow3));
    expect(await run("install", REPO, "--dry-run", "--json")).toBe(0);
    expect(json()).toMatchObject({
      id: "god-of-war-iii-remastered",
      version: "windows-v3.3.0",
      recognised: { tag: "windows-v2.4.1", asset: "gow3-x86_64.AppImage" },
    });
    expect(await run("install", REPO)).toBe(0);
    expect(out.at(-1)).toContain(
      `the installed god-of-war-iii-remastered unknown is ${REPO} windows-v2.4.1 (gow3-x86_64.AppImage, same SHA-256)`,
    );
  });

  it("makes a recognised catalog app the catalog app, under its id", async () => {
    const { run, json, home } = setup({
      [RELEASES]: {
        body: JSON.stringify([
          release("v1.2.0"),
          release("v1.1.0", {
            assets: [
              {
                name: "Kapitaen-v1.1.0-x86_64.AppImage",
                size: ownBuild.length,
                browser_download_url: `${DOWNLOAD}/v1.1.0/k.AppImage`,
                digest: sha256Of(ownBuild),
              },
            ],
          }),
        ]),
      },
    });
    const downloads = join(home, "Downloads");
    mkdirSync(downloads, { recursive: true });
    writeFileSync(join(downloads, "captain.AppImage"), ownBuild, { mode: 0o755 });
    expect(await run("adopt", join(downloads, "captain.AppImage"), "--json")).toBe(0);
    const before = json();
    expect(before).toMatchObject({ id: "captain", source: "local" });

    expect(await run("install", "kapitaen", "--json")).toBe(0);
    expect(json()).toMatchObject({
      id: "kapitaen",
      name: "Kapitän",
      source: "catalog",
      repo: "seefahrt/kapitaen",
      activeVersion: "v1.2.0",
      versions: expect.arrayContaining([
        expect.objectContaining({ version: "v1.1.0", file: before.versions[0].file }),
      ]),
    });
    expect(existsSync(before.desktopFile)).toBe(false);
    expect(existsSync(json().desktopFile)).toBe(true);
    expect(await run("list", "--json")).toBe(0);
    expect(json().map((app: { id: string }) => app.id)).toEqual(["kapitaen"]);
  });
});

describe("adopting with a repository", () => {
  it("takes the version from the release whose file has the same digest", async () => {
    const { run, json, put } = withSpartanPort();
    const file = put("god_of_war_iii_remastered.appimage", gow3);
    expect(await run("adopt", file, "--repo", REPO, "--json")).toBe(0);
    expect(json()).toMatchObject({ id: "spartanport", source: "github", activeVersion: "windows-v2.4.1" });
    expect(await run("update", "--check", "--json")).toBe(0);
    expect(json()).toMatchObject([{ app: "spartanport", latest: "windows-v3.3.0", available: true }]);
  });

  it("keeps a version given with --version", async () => {
    const { run, json, put } = withSpartanPort();
    const file = put("god_of_war_iii_remastered.appimage", gow3);
    expect(await run("adopt", file, "--repo", REPO, "--version", "2.4.1", "--json")).toBe(0);
    expect(json()).toMatchObject({ activeVersion: "2.4.1" });
  });
});

describe("adopting the same file twice", () => {
  it("adopts one of two copies and leaves the other where it is, marked in the scan", async () => {
    // The user's Gear Lever folder: eglantine.appimage and eglantine.appimage_v0_1_0-rc3.appimage, one file
    const { run, json, put } = withSpartanPort();
    const first = put("eglantine.appimage", eglantine);
    const second = put("eglantine.appimage_v0_1_0-rc3.appimage", eglantine);
    expect(await run("adopt", first, "--repo", "Eglantine-Community/Eglantine", "--json")).toBe(0);
    expect(json()).toMatchObject({ id: "eglantine", repo: "Eglantine-Community/Eglantine" });

    expect(await run("scan", "--json")).toBe(0);
    expect(json()).toMatchObject([
      { path: second, duplicate: { app: "eglantine", name: "Eglantine", version: "unknown" } },
    ]);
    expect(await run("adopt", second, "--json")).toBe(1);
    expect(json().error).toMatchObject({ code: "duplicate", app: "eglantine", version: "unknown" });
    expect(existsSync(second)).toBe(true);
    expect(await run("list", "--json")).toBe(0);
    expect(json()).toHaveLength(1);
  });
});

describe("adopting a file whose installed copy is gone", () => {
  it("takes it back under the app instead of refusing it as a duplicate", async () => {
    // Adopting a version whose file is no longer on disk was allowed before (`same && existsSync(same.file)`)
    const { run, json, put } = withSpartanPort();
    expect(await run("adopt", put("eglantine.appimage", ownBuild), "--json")).toBe(0);
    const gone = json().versions[0].file;
    rmSync(gone);

    expect(await run("adopt", put("eglantine.appimage", ownBuild), "--json")).toBe(0);
    expect(json()).toMatchObject({ id: "eglantine", activeVersion: "unknown" });
    expect(existsSync(gone)).toBe(true);
  });
});
