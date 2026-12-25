import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { pendingUpdate } from "../../shared/installed.ts";
import { atomFeed } from "../github/testing.ts";
import { appImage, binary, DOWNLOAD, RELEASES, release, setup } from "./testing.ts";

/*
 * Acceptance of step 4 (PLAN.md): updating, switching version and pinning through the command line, with a
 * temporary HOME and GitHub replaced by a fake. The rule for old versions is checked on disk after each step.
 */

const FEED = "https://github.com/seefahrt/kapitaen/releases.atom";

const publish = (routes: ReturnType<typeof setup>["routes"], tags: string[]) => {
  routes[RELEASES] = { body: JSON.stringify(tags.map((tag) => release(tag))) };
  for (const tag of tags) routes[`${DOWNLOAD}/${tag}/k.AppImage`] = binary(appImage);
};

function kapitaen() {
  const context = setup();
  const folder = join(context.home, "Applications", "kapitaen");
  const desktop = join(context.home, ".local", "share", "applications", "imageladen-kapitaen.desktop");
  const onDisk = (version: string) => existsSync(join(folder, `${version}.AppImage`));
  const execOf = () => /^Exec=(.*)$/m.exec(readFileSync(desktop, "utf8"))?.[1];
  const downloads = () => context.calls.filter((call) => call.url.endsWith(".AppImage")).length;
  return { ...context, folder, onDisk, execOf, downloads };
}

describe("laden update without an answer from GitHub", () => {
  it("does not claim that everything is up to date", async () => {
    const { run, json, err, routes } = kapitaen();
    await run("install", "kapitaen");
    routes[RELEASES] = { status: 503 };
    expect(await run("update", "--check")).toBe(5);
    expect(err.at(-1)).toContain("check failed: GitHub cannot be reached");
    expect(await run("update", "--json")).toBe(5);
    expect(json().error).toMatchObject({ code: "check_failed", unchecked: [{ app: "kapitaen" }] });
    expect(await run("update", "--dry-run")).toBe(5);
    expect(await run("list", "--json")).toBe(0);
  });

  it("names a repository that is gone, without failing every run from now on", async () => {
    const { run, out, routes } = kapitaen();
    await run("install", "kapitaen");
    routes[RELEASES] = { status: 404 };
    expect(await run("update", "--check")).toBe(0);
    expect(out.at(-1)).toContain("the repository is gone from GitHub");
    expect(await run("update")).toBe(0);
  });
});

describe("laden update", () => {
  it("finds, shows and installs an update, keeping the previous version on disk", async () => {
    const { run, json, onDisk, execOf, folder, downloads } = kapitaen();
    expect(await run("install", "kapitaen", "--version", "v1.1.0")).toBe(0);

    expect(await run("list", "--updates", "--json")).toBe(0);
    expect(json()).toEqual([
      { app: "kapitaen", current: "v1.1.0", latest: "v1.2.0", available: true, pinned: false },
    ]);
    expect(await run("list", "--json")).toBe(0);
    expect(json()[0]).toMatchObject({ activeVersion: "v1.1.0", latestVersion: "v1.2.0" });

    expect(await run("update", "kapitaen", "--dry-run", "--json")).toBe(0);
    expect(json()).toMatchObject({
      dryRun: true,
      version: "v1.2.0",
      asset: "Kapitaen-v1.2.0-x86_64.AppImage",
    });
    expect(downloads()).toBe(1);

    expect(await run("update", "--json")).toBe(0);
    expect(json().updated).toMatchObject([{ from: "v1.1.0", to: "v1.2.0" }]);
    expect(execOf()).toBe(`"${join(folder, "v1.2.0.AppImage")}" %U`);
    expect([onDisk("v1.1.0"), onDisk("v1.2.0")]).toEqual([true, true]);

    expect(await run("update", "kapitaen", "--json")).toBe(0);
    expect(json()).toMatchObject({ from: "v1.2.0", to: null });
    expect(await run("list", "--updates", "--json")).toBe(0);
    expect(json()).toEqual([]);
  });

  it("deletes versions older than the previous one, and a newer pre-release is no reason to go back", async () => {
    const { run, json, onDisk, routes } = kapitaen();
    expect(await run("install", "kapitaen", "--version", "v1.1.0")).toBe(0);
    expect(await run("update", "kapitaen")).toBe(0);
    publish(routes, ["v1.3.0", "v1.2.0", "v1.1.0"]);
    expect(await run("update", "kapitaen", "--json")).toBe(0);
    expect(json()).toMatchObject({ from: "v1.2.0", to: "v1.3.0" });
    expect(json().removed).toEqual([expect.stringContaining("v1.1.0.AppImage")]);
    expect([onDisk("v1.1.0"), onDisk("v1.2.0"), onDisk("v1.3.0")]).toEqual([false, true, true]);

    routes[RELEASES] = {
      body: JSON.stringify([release("v1.4.0-rc1", { prerelease: true }), release("v1.3.0")]),
    };
    routes[`${DOWNLOAD}/v1.4.0-rc1/k.AppImage`] = binary(appImage);
    expect(await run("version", "kapitaen", "v1.4.0-rc1")).toBe(0);
    expect(await run("update", "--check", "--json")).toBe(0);
    expect(json()).toMatchObject([{ current: "v1.4.0-rc1", latest: null, available: false }]);
  });

  it("asks no API without a token while the feed shows the active version", async () => {
    const { run, json, calls, routes } = kapitaen();
    expect(await run("install", "kapitaen")).toBe(0);
    routes[FEED] = { body: atomFeed("seefahrt/kapitaen", ["v1.2.0", "v1.1.0"]) };
    const api = () => calls.filter((call) => call.url === RELEASES).length;
    const before = api();
    expect(await run("update", "--check", "--json")).toBe(0);
    expect(json()).toMatchObject([{ current: "v1.2.0", latest: null }]);
    expect(api()).toBe(before);

    publish(routes, ["v1.3.0", "v1.2.0"]);
    routes[FEED] = { body: atomFeed("seefahrt/kapitaen", ["v1.3.0", "v1.2.0"]) };
    expect(await run("update", "--check", "--json")).toBe(0);
    expect(json()).toMatchObject([{ current: "v1.2.0", latest: "v1.3.0", available: true }]);
    expect(api()).toBe(before + 1);
  });

  it("ends with the right codes", async () => {
    const { run, json } = kapitaen();
    expect(await run("update", "kapitaen", "--json")).toBe(3);
    expect(json().error.code).toBe("not_installed");
    expect(await run("update", "a", "b")).toBe(2);
    expect(await run("version", "kapitaen")).toBe(2);
    expect(await run("version", "kapitaen", "v1", "--pin", "--unpin")).toBe(2);
    expect(await run("mode", "kapitaen", "sometimes")).toBe(2);
    expect(await run("install", "kapitaen")).toBe(0);
    expect(await run("version", "kapitaen", "v9.9.9", "--json")).toBe(3);
    expect(json().error.code).toBe("version_not_found");
  });
});

describe("laden version and pinning", () => {
  it("switches back from disk, pins, holds updates off and lets them in after unpinning", async () => {
    const { run, json, onDisk, execOf, folder, downloads, routes } = kapitaen();
    expect(await run("install", "kapitaen", "--version", "v1.1.0")).toBe(0);
    expect(await run("update", "kapitaen")).toBe(0);
    expect(downloads()).toBe(2);

    expect(await run("version", "kapitaen", "1.1.0", "--pin", "--json")).toBe(0);
    expect(json().app).toMatchObject({ activeVersion: "v1.1.0" });
    expect(json().app.versions.find((item: { pinned: boolean }) => item.pinned).version).toBe("v1.1.0");
    expect(downloads()).toBe(2);
    expect(execOf()).toBe(`"${join(folder, "v1.1.0.AppImage")}" %U`);

    expect(await run("update", "kapitaen", "--json")).toBe(1);
    expect(json().error).toMatchObject({ code: "pinned", version: "v1.1.0" });
    expect(await run("update", "--json")).toBe(0);
    expect(json().updated).toEqual([]);
    expect(await run("list", "--updates", "--json")).toBe(0);
    expect(json()).toMatchObject([{ current: "v1.1.0", latest: "v1.2.0", available: false, pinned: true }]);

    // A newer release while pinned: the pinned and the previous version stay, nothing is downloaded
    publish(routes, ["v1.3.0", "v1.2.0", "v1.1.0"]);
    expect(await run("update")).toBe(0);
    expect(downloads()).toBe(2);

    expect(await run("version", "kapitaen", "v1.1.0", "--unpin")).toBe(0);
    expect(await run("update", "kapitaen", "--json")).toBe(0);
    expect(json()).toMatchObject({ from: "v1.1.0", to: "v1.3.0" });
    expect([onDisk("v1.1.0"), onDisk("v1.2.0"), onDisk("v1.3.0")]).toEqual([true, false, true]);
  });

  it("downloads a version that is no longer on disk, and a pinned app stays pinned when it switches", async () => {
    const { run, json, onDisk, downloads, routes } = kapitaen();
    publish(routes, ["v1.3.0", "v1.2.0", "v1.1.0"]);
    expect(await run("install", "kapitaen", "--version", "v1.1.0")).toBe(0);
    expect(await run("update", "kapitaen")).toBe(0);
    expect(await run("version", "kapitaen", "v1.2.0", "--pin")).toBe(0);
    expect(downloads()).toBe(3);
    expect([onDisk("v1.1.0"), onDisk("v1.2.0"), onDisk("v1.3.0")]).toEqual([false, true, true]);

    expect(await run("version", "kapitaen", "v1.1.0", "--json")).toBe(0);
    expect(downloads()).toBe(4);
    const pinned = json().app.versions.filter((item: { pinned: boolean }) => item.pinned);
    expect(pinned.map((item: { version: string }) => item.version)).toEqual(["v1.1.0"]);
    expect([onDisk("v1.1.0"), onDisk("v1.2.0"), onDisk("v1.3.0")]).toEqual([true, true, false]);
  });

  it("offers no update to an older version after switching past the one the last check found", async () => {
    const { run, json, routes } = kapitaen();
    expect(await run("install", "kapitaen", "--version", "v1.1.0")).toBe(0);
    expect(await run("list", "--updates", "--json")).toBe(0);
    expect(json()).toMatchObject([{ current: "v1.1.0", latest: "v1.2.0", available: true }]);

    publish(routes, ["v1.3.0", "v1.2.0", "v1.1.0"]);
    expect(await run("version", "kapitaen", "v1.3.0")).toBe(0);
    expect(await run("list", "--json")).toBe(0);
    const app = json()[0];
    expect(app.activeVersion).toBe("v1.3.0");
    expect(pendingUpdate(app)).toBeUndefined();
  });

  it("offers no update to an older version after installing past the one the last check found", async () => {
    const { run, json, routes } = kapitaen();
    expect(await run("install", "kapitaen", "--version", "v1.1.0")).toBe(0);
    expect(await run("list", "--updates")).toBe(0);
    publish(routes, ["v1.3.0", "v1.2.0", "v1.1.0"]);
    expect(await run("install", "kapitaen", "--version", "v1.3.0")).toBe(0);
    expect(await run("list", "--json")).toBe(0);
    expect(pendingUpdate(json()[0])).toBeUndefined();
  });

  it("sets the update mode", async () => {
    const { run, json } = kapitaen();
    expect(await run("install", "kapitaen")).toBe(0);
    expect(await run("mode", "kapitaen", "notify", "--json")).toBe(0);
    expect(json()).toMatchObject({ mode: "notify" });
  });
});

describe("laden install on a pinned app", () => {
  it("moves the pin to the version it installs, as switching does", async () => {
    const { run, json } = kapitaen();
    expect(await run("install", "kapitaen", "--version", "v1.1.0")).toBe(0);
    expect(await run("version", "kapitaen", "v1.1.0", "--pin")).toBe(0);
    expect(await run("install", "kapitaen", "--version", "v1.2.0")).toBe(0);
    expect(await run("list", "--json")).toBe(0);
    const pinned = () => json()[0].versions.filter((item: { pinned: boolean }) => item.pinned);
    expect(json()[0].activeVersion).toBe("v1.2.0");
    expect(pinned().map((item: { version: string }) => item.version)).toEqual(["v1.2.0"]);
    expect(await run("install", "kapitaen", "--version", "v1.1.0")).toBe(0);
    expect(await run("list", "--json")).toBe(0);
    expect(pinned().map((item: { version: string }) => item.version)).toEqual(["v1.1.0"]);
  });
});
