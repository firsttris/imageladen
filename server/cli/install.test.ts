import { spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { installedAppSchema } from "../../shared/installed.ts";
import { sampleCatalog } from "../catalog/testing.ts";
import { createContext } from "../context.ts";
import { apiRelease, fakeFetcher, type Route } from "../github/testing.ts";
import { fakeAppImage, pngHeader, sha256Of } from "../installer/testing.ts";
import { runCli } from "./index.ts";

/*
 * Acceptance of step 3 (PLAN.md): `laden install`, `laden list` and `laden remove` with a temporary HOME, GitHub
 * replaced by a fake, and the start menu entry checked with desktop-file-validate where it is installed.
 */

const RELEASES = "https://api.github.com/repos/seefahrt/kapitaen/releases?per_page=20";
const DOWNLOAD = "https://github.com/seefahrt/kapitaen/releases/download";

const appImage = fakeAppImage({
  files: {
    "kapitaen.desktop":
      "[Desktop Entry]\nType=Application\nName=Kapitän\nExec=AppRun %U\nIcon=kapitaen\nCategories=Game;\n",
    "usr/share/icons/hicolor/256x256/apps/kapitaen.png": pngHeader(256),
    "kapitaen.png": pngHeader(256),
  },
  links: { ".DirIcon": "kapitaen.png" },
});

const release = (tag: string, overrides: Record<string, unknown> = {}) =>
  apiRelease(tag, {
    assets: [
      {
        name: `Kapitaen-${tag}-x86_64.AppImage`,
        size: appImage.length,
        browser_download_url: `${DOWNLOAD}/${tag}/k.AppImage`,
        digest: sha256Of(appImage),
      },
      {
        name: `Kapitaen-${tag}-aarch64.AppImage`,
        size: 1,
        browser_download_url: `${DOWNLOAD}/${tag}/arm.AppImage`,
        digest: null,
      },
      {
        name: `Kapitaen-${tag}-x86_64.AppImage.zsync`,
        size: 1,
        browser_download_url: `${DOWNLOAD}/${tag}/z`,
        digest: null,
      },
    ],
    ...overrides,
  });

const binary = (body: Uint8Array): Route => ({ body: body as unknown as string });

function setup(routes: Record<string, Route> = {}) {
  const home = mkdtempSync(join(tmpdir(), "imageladen-home-"));
  writeFileSync(join(home, "catalog.json"), JSON.stringify(sampleCatalog));
  const { fetcher, calls } = fakeFetcher({
    [RELEASES]: {
      body: JSON.stringify([
        release("v1.3.0-rc1", { prerelease: true }),
        release("v1.2.0"),
        release("v1.1.0"),
      ]),
    },
    [`${DOWNLOAD}/v1.2.0/k.AppImage`]: binary(appImage),
    [`${DOWNLOAD}/v1.1.0/k.AppImage`]: binary(appImage),
    ...routes,
  });
  const out: string[] = [];
  const err: string[] = [];
  const env = { HOME: home, IMAGELADEN_CATALOG: join(home, "catalog.json") };
  const run = (...argv: string[]) =>
    runCli(argv, {
      io: { out: (text) => out.push(text), err: (text) => err.push(text) },
      context: () => createContext({ env, fetcher: fetcher as typeof fetch }),
    });
  const json = () => JSON.parse(out.at(-1) ?? "null");
  return { run, out, err, json, home, calls };
}

const validator = spawnSync("desktop-file-validate", ["--help"]).error === undefined;

describe("laden install, list and remove", () => {
  it("installs the newest stable release, lists it and removes it without leftovers", async () => {
    const { run, json, home, err } = setup();
    expect(await run("install", "kapitaen", "--json")).toBe(0);
    const app = installedAppSchema.parse(json());
    expect(app).toMatchObject({ id: "kapitaen", activeVersion: "v1.2.0", source: "catalog" });
    const file = join(home, "Applications", "kapitaen", "v1.2.0.AppImage");
    expect(app.versions[0]).toMatchObject({
      file,
      digest: sha256Of(appImage),
      asset: "Kapitaen-v1.2.0-x86_64.AppImage",
    });
    expect(statSync(file).mode & 0o111).not.toBe(0);
    expect(err.some((line) => line.startsWith("downloading"))).toBe(true);

    const desktop = join(home, ".local", "share", "applications", "imageladen-kapitaen.desktop");
    expect(app.desktopFile).toBe(desktop);
    const entry = readFileSync(desktop, "utf8");
    expect(entry).toContain(`Exec="${file}" %U`);
    expect(entry).toContain("Icon=imageladen-kapitaen");
    expect(app.iconFiles).toEqual([
      join(home, ".local", "share", "icons", "hicolor", "256x256", "apps", "imageladen-kapitaen.png"),
    ]);
    if (validator || process.env.CI)
      expect(spawnSync("desktop-file-validate", [desktop], { encoding: "utf8" }).stdout).toBe("");

    expect(await run("list", "--json")).toBe(0);
    expect(json()).toMatchObject([{ id: "kapitaen", activeVersion: "v1.2.0" }]);

    expect(await run("remove", "kapitaen", "--json")).toBe(0);
    expect([file, desktop, ...app.iconFiles].filter(existsSync)).toEqual([]);
    expect(existsSync(join(home, "Applications", "kapitaen"))).toBe(false);
    await run("list", "--json");
    expect(json()).toEqual([]);
  });

  it("installs a chosen version by repository, and the same version again changes nothing", async () => {
    const { run, json, calls } = setup();
    expect(await run("install", "https://github.com/seefahrt/kapitaen", "--version", "1.1.0", "--json")).toBe(
      0,
    );
    expect(json()).toMatchObject({ id: "kapitaen", activeVersion: "v1.1.0" });
    const downloads = () => calls.filter((call) => call.url.includes("/download/")).length;
    expect(downloads()).toBe(1);
    expect(await run("install", "seefahrt/kapitaen", "--version", "v1.1.0", "--json")).toBe(0);
    expect(downloads()).toBe(1);
  });
});

describe("laden install and remove, edge cases", () => {
  it("shows what it would do with --dry-run and touches nothing", async () => {
    const { run, json, home } = setup();
    expect(await run("install", "kapitaen", "--dry-run", "--json")).toBe(0);
    expect(json()).toMatchObject({
      dryRun: true,
      version: "v1.2.0",
      asset: "Kapitaen-v1.2.0-x86_64.AppImage",
    });
    expect(existsSync(join(home, "Applications"))).toBe(false);
    await run("install", "kapitaen");
    expect(await run("remove", "kapitaen", "--dry-run", "--json")).toBe(0);
    expect(json().files).toHaveLength(3);
    expect(existsSync(join(home, "Applications", "kapitaen", "v1.2.0.AppImage"))).toBe(true);
  });

  it("ends with exit code 4 and the candidates when the release is ambiguous, and --asset settles it", async () => {
    const twin = release("v1.2.0");
    twin.assets.push({
      ...twin.assets[0],
      name: "Kapitaen-v1.2.0-x86_64-legacy.AppImage",
    } as (typeof twin.assets)[0]);
    const { run, json } = setup({ [RELEASES]: { body: JSON.stringify([twin]) } });
    expect(await run("install", "kapitaen", "--json")).toBe(4);
    expect(json().error).toMatchObject({
      code: "ambiguous_asset",
      candidates: expect.arrayContaining(["Kapitaen-v1.2.0-x86_64-legacy.AppImage"]),
    });
    expect(
      await run("install", "kapitaen", "--asset", "Kapitaen-v1.2.0-x86_64-legacy.AppImage", "--json"),
    ).toBe(0);
  });

  it("deletes the file on a checksum mismatch and keeps nothing installed", async () => {
    const bad = release("v1.2.0");
    bad.assets[0] = { ...bad.assets[0], digest: `sha256:${"0".repeat(64)}` } as (typeof bad.assets)[0];
    const { run, json, home } = setup({ [RELEASES]: { body: JSON.stringify([bad]) } });
    expect(await run("install", "kapitaen", "--json")).toBe(1);
    expect(json().error.code).toBe("checksum_mismatch");
    expect(existsSync(join(home, "Applications", "kapitaen", "v1.2.0.AppImage.part"))).toBe(false);
    await run("list", "--json");
    expect(json()).toEqual([]);
  });

  it("keeps a repository outside the catalog apart from an installed app of the same name", async () => {
    const fork = release("v1.2.0");
    fork.assets = [
      { ...fork.assets[0], browser_download_url: "https://github.com/matrose/kapitaen/k" },
    ] as typeof fork.assets;
    const { run, json } = setup({
      "https://api.github.com/repos/matrose/kapitaen/releases?per_page=20": { body: JSON.stringify([fork]) },
      "https://github.com/matrose/kapitaen/k": binary(appImage),
    });
    expect(await run("install", "kapitaen", "--json")).toBe(0);
    expect(await run("install", "matrose/kapitaen", "--json")).toBe(0);
    expect(json()).toMatchObject({ repo: "matrose/kapitaen", source: "github" });
    await run("list", "--json");
    expect(
      json()
        .map((app: { repo: string }) => app.repo)
        .sort(),
    ).toEqual(["matrose/kapitaen", "seefahrt/kapitaen"]);
  });

  it("ends with the right codes for unknown apps, versions and removals", async () => {
    const { run, json } = setup();
    expect(await run("install", "nope", "--json")).toBe(3);
    expect(await run("install", "kapitaen", "--version", "9.9.9", "--json")).toBe(3);
    expect(json().error.code).toBe("version_not_found");
    expect(await run("remove", "kapitaen", "--json")).toBe(3);
    expect(json().error.code).toBe("not_installed");
    expect(await run("install", "--json")).toBe(2);
  });
});
