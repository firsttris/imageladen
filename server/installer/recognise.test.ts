import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { sampleCatalog } from "../catalog/testing.ts";
import { createContext } from "../context.ts";
import { parseApiReleases } from "../github/releases.ts";
import { apiRelease, fakeFetcher, type Route } from "../github/testing.ts";
import { recordInstall } from "../registry/index.ts";
import spartanport from "./fixtures/spartanport.json" with { type: "json" };
import { MAX_PAGES, matchDigest, recogniseLocal, releaseOfDigest } from "./recognise.ts";

/*
 * Recognising an AppImage by its digest (PLAN.md), with the real releases of FelipePrado0/SpartanPort (fetched
 * 2026-12-21, AppImage files only): the user's adopted `god_of_war_iii_remastered.appimage` has the digest of
 * `gow3-x86_64.AppImage` in `windows-v2.4.1`, the 21st release, on the second page of twenty.
 */

const REPO = "FelipePrado0/SpartanPort";
const PAGE = `https://api.github.com/repos/${REPO}/releases?per_page=20`;
const GOW3 = "sha256:01a379ab691a230d75641ae3cb11fa36933d3603c085dc14c1ae1f6b776a3899";

const releasesJson = (from: number, to: number) =>
  JSON.stringify(
    spartanport.slice(from, to).map((release) =>
      apiRelease(release.tag, {
        prerelease: release.prerelease,
        html_url: `https://github.com/${REPO}/releases/tag/${release.tag}`,
        assets: release.assets.map((asset) => ({
          name: asset.name,
          size: 1,
          browser_download_url: `https://github.com/${REPO}/releases/download/${release.tag}/${asset.name}`,
          digest: asset.digest,
        })),
      }),
    ),
  );

function context(routes: Record<string, Route> = {}) {
  const home = mkdtempSync(join(tmpdir(), "imageladen-home-"));
  writeFileSync(join(home, "catalog.json"), JSON.stringify(sampleCatalog));
  const { fetcher, calls } = fakeFetcher({
    [PAGE]: { body: releasesJson(0, 20) },
    [`${PAGE}&page=2`]: { body: releasesJson(20, 40) },
    ...routes,
  });
  const env = { HOME: home, IMAGELADEN_CATALOG: join(home, "catalog.json") };
  const ctx = createContext({ env, fetcher: fetcher as typeof fetch });
  return { ctx, calls, home };
}

/** An app adopted without a repository, as the user's God of War III was */
const local = (ctx: ReturnType<typeof context>["ctx"], digest: string) =>
  recordInstall(ctx.db, {
    id: "god-of-war-iii-remastered",
    name: "God Of War Iii Remastered",
    repo: "",
    source: "local",
    desktopFile: "/nowhere.desktop",
    iconFiles: [],
    version: { version: "unknown", file: "/nowhere/unknown.AppImage", asset: "x", size: 1, digest },
  });

describe("matchDigest", () => {
  it("finds a file by its digest whatever its name, in any case", () => {
    const releases = spartanport.map((release) => ({
      tag: release.tag,
      assets: release.assets.map((asset) => ({ ...asset, size: 1, url: "" })),
      name: release.tag,
      publishedAt: null,
      prerelease: release.prerelease,
      notes: "",
      notesHtml: "",
      url: "",
    }));
    const found = matchDigest(releases, new Map([[GOW3, "mine"]]));
    expect(found).toMatchObject({
      release: { tag: "windows-v2.4.1" },
      asset: { name: "gow3-x86_64.AppImage" },
      value: "mine",
    });
    expect(matchDigest(releases, new Map([["sha256:00", 1]]))).toBeUndefined();
  });
});

describe("recogniseLocal", () => {
  it("finds the local app on the second page and names the release", async () => {
    const { ctx, calls } = context();
    local(ctx, GOW3);
    // The first page is the one the install flow fetched already
    const first = parseApiReleases(releasesJson(0, 20)) ?? [];
    const found = await recogniseLocal(ctx, { repo: REPO, defaultBranch: "HEAD", readmePath: null }, first);
    expect(found).toEqual({
      app: "god-of-war-iii-remastered",
      appName: "God Of War Iii Remastered",
      id: "god-of-war-iii-remastered",
      name: "God Of War Iii Remastered",
      repo: REPO,
      source: "github",
      version: "unknown",
      tag: "windows-v2.4.1",
      asset: "gow3-x86_64.AppImage",
    });
    expect(calls.map((call) => call.url)).toEqual([`${PAGE}&page=2`]);
  });

  it("asks nothing without a local app, and nothing when the repository is installed already", async () => {
    const { ctx, calls } = context();
    const ref = { repo: REPO, defaultBranch: "HEAD", readmePath: null };
    expect(await recogniseLocal(ctx, ref, [])).toBeUndefined();
    local(ctx, GOW3);
    recordInstall(ctx.db, {
      id: "spartanport",
      name: "SpartanPort",
      repo: REPO,
      source: "github",
      desktopFile: "/nowhere.desktop",
      iconFiles: [],
      version: { version: "windows-v3.3.0", file: "/x", asset: "x", size: 1, digest: "" },
    });
    expect(await recogniseLocal(ctx, ref, [])).toBeUndefined();
    expect(calls).toHaveLength(0);
  });
});

describe("releaseOfDigest", () => {
  it("reads at most MAX_PAGES pages while they are full", async () => {
    const full = releasesJson(0, 20);
    const { ctx, calls } = context({
      [`${PAGE}&page=2`]: { body: full },
      [`${PAGE}&page=3`]: { body: full },
      [`${PAGE}&page=4`]: { body: full },
    });
    expect(await releaseOfDigest(ctx, REPO, "sha256:00")).toBeUndefined();
    expect(calls.filter((call) => call.url.startsWith(PAGE))).toHaveLength(MAX_PAGES);
  });

  it("names the release of the user's file, and asks further pages with ETag the next time, the first not within minutes", async () => {
    const { ctx, calls } = context({
      [PAGE]: { body: releasesJson(0, 20), headers: { etag: '"one"' } },
      [`${PAGE}&page=2`]: { body: releasesJson(20, 40), headers: { etag: '"two"' } },
    });
    expect(await releaseOfDigest(ctx, REPO, GOW3.toUpperCase())).toEqual({
      tag: "windows-v2.4.1",
      asset: "gow3-x86_64.AppImage",
    });
    await releaseOfDigest(ctx, REPO, GOW3);
    expect(calls.slice(2).map((call) => call.headers["if-none-match"])).toEqual(['"two"']);
  });
});
