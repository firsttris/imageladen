import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { SELF } from "../../shared/self.ts";
import { versionInfo } from "../../shared/version.ts";
import { fakeRunner } from "../cli/testing.ts";
import { createContext } from "../context.ts";
import { apiRelease, fakeFetcher, type Route } from "../github/testing.ts";
import { fakeAppImage, pngHeader } from "../installer/testing.ts";
import { setUpSelf } from "./index.ts";
import { type Launch, launchDetached, restartSelf, selfStatus } from "./update.ts";

const desktop = readFileSync(new URL("../../packaging/imageladen.desktop", import.meta.url), "utf8");
const image = fakeAppImage({
  files: { "imageladen.desktop": desktop, "imageladen.png": pngHeader(256) },
  links: { ".DirIcon": "imageladen.png" },
});
const tag = `v${versionInfo.version}`;
const RELEASES = `https://api.github.com/repos/${SELF.repo}/releases?per_page=20`;

function fresh(routes: Record<string, Route> = {}) {
  const home = mkdtempSync(join(tmpdir(), "imageladen-home-"));
  const { fetcher } = fakeFetcher(routes);
  const ctx = createContext({
    env: { HOME: home, APPIMAGE: "/tmp/old.AppImage", APPDIR: "/tmp/.mount", KEEP: "1" },
    run: fakeRunner().run,
    fetcher: fetcher as typeof fetch,
  });
  const download = join(home, "Downloads", "Imageladen-x86_64.AppImage");
  mkdirSync(join(home, "Downloads"), { recursive: true });
  writeFileSync(download, image, { mode: 0o755 });
  return { home, ctx, download };
}

/** A launch that records what it was asked to start */
function recordLaunch(succeeds = true) {
  const started: Parameters<Launch>[] = [];
  const launch: Launch = async (...args) => {
    started.push(args);
    return succeeds;
  };
  return { launch, started };
}

describe("selfStatus", () => {
  it("knows no installed version while Imageladen is not set up", async () => {
    const { ctx } = fresh();
    expect(await selfStatus(ctx, versionInfo.version)).toEqual({
      running: tag,
      installed: null,
      update: null,
    });
  });

  it("names a newer release of Imageladen", async () => {
    const releases = [apiRelease("v99.0.0", { assets: [] }), apiRelease(tag, { assets: [] })];
    const { ctx, download } = fresh({ [RELEASES]: { body: JSON.stringify(releases) } });
    await setUpSelf(ctx, download, versionInfo.version);
    expect(await selfStatus(ctx, versionInfo.version)).toEqual({
      running: tag,
      installed: tag,
      update: "v99.0.0",
    });
  });

  it("answers without an update when the check fails", async () => {
    const { ctx, download } = fresh({ [RELEASES]: { status: 500 } });
    await setUpSelf(ctx, download, versionInfo.version);
    expect(await selfStatus(ctx, versionInfo.version)).toEqual({
      running: tag,
      installed: tag,
      update: null,
    });
  });
});

describe("restartSelf", () => {
  it("starts the installed version without the runtime's variables and ends this process", async () => {
    const { ctx, download, home } = fresh();
    await setUpSelf(ctx, download, versionInfo.version);
    const { launch, started } = recordLaunch();
    const exits: true[] = [];
    expect(await restartSelf(ctx, launch, () => exits.push(true))).toEqual({ ok: true });
    expect(started).toHaveLength(1);
    const [file, args, env] = started[0] ?? [];
    expect(file).toBe(join(home, "Applications", SELF.id, `${tag}.AppImage`));
    expect(args).toEqual(["open"]);
    expect(env).toMatchObject({ HOME: home, KEEP: "1" });
    expect(env).not.toHaveProperty("APPIMAGE");
    expect(env).not.toHaveProperty("APPDIR");
    expect(exits).toHaveLength(1);
  });

  it("starts nothing while Imageladen is not set up", async () => {
    const { ctx } = fresh();
    const { launch, started } = recordLaunch();
    expect(await restartSelf(ctx, launch, () => {})).toMatchObject({ ok: false, code: "not_installed" });
    expect(started).toHaveLength(0);
  });

  it("keeps running when the new version does not start", async () => {
    const { ctx, download } = fresh();
    await setUpSelf(ctx, download, versionInfo.version);
    const exits: true[] = [];
    const result = await restartSelf(ctx, recordLaunch(false).launch, () => exits.push(true));
    expect(result).toMatchObject({ ok: false, code: "open_failed" });
    expect(exits).toHaveLength(0);
  });
});

describe("launchDetached", () => {
  it("reports a file that cannot start, so the service keeps running", async () => {
    const dir = mkdtempSync(join(tmpdir(), "imageladen-launch-"));
    const plain = join(dir, "plain.AppImage");
    writeFileSync(plain, "not a program", { mode: 0o644 });
    expect(await launchDetached(join(dir, "missing.AppImage"), ["open"], {})).toBe(false);
    expect(await launchDetached(plain, ["open"], {})).toBe(false);
  });

  it("starts a program", async () => {
    expect(await launchDetached("/bin/true", [], {})).toBe(true);
  });
});
