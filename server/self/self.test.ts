import {
  existsSync,
  lstatSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readlinkSync,
  renameSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { SELF } from "../../shared/self.ts";
import { versionInfo } from "../../shared/version.ts";
import { fakeRunner } from "../cli/testing.ts";
import { createContext } from "../context.ts";
import { remove } from "../installer/index.ts";
import { acquireLock } from "../installer/lock.ts";
import { fakeAppImage, pngHeader } from "../installer/testing.ts";
import { getInstalled } from "../registry/index.ts";
import { followSelf } from "../timer/link.ts";
import { WAYLAND_APP_ID } from "../window.ts";
import { ownImage, setUpSelf } from "./index.ts";

/*
 * Acceptance of step 7 (PLAN.md), the part that runs without a release: the AppImage sets itself up on a fresh
 * HOME and follows its own updates. The AppImage is a stand-in carrying Imageladen's real desktop entry.
 */

const desktop = readFileSync(new URL("../../packaging/imageladen.desktop", import.meta.url), "utf8");
const image = fakeAppImage({
  files: { "imageladen.desktop": desktop, "imageladen.png": pngHeader(256) },
  links: { ".DirIcon": "imageladen.png" },
});
const tag = `v${versionInfo.version}`;

function fresh(env: Record<string, string> = {}) {
  const home = mkdtempSync(join(tmpdir(), "imageladen-home-"));
  const runner = fakeRunner();
  const ctx = createContext({ env: { HOME: home, ...env }, run: runner.run });
  const download = join(home, "Downloads", "Imageladen-x86_64.AppImage");
  mkdirSync(join(home, "Downloads"), { recursive: true });
  writeFileSync(download, image, { mode: 0o755 });
  const folder = join(home, "Applications", SELF.id);
  const link = join(home, ".local", "bin", "laden");
  const service = () =>
    readFileSync(join(home, ".config", "systemd", "user", "imageladen-update.service"), "utf8");
  return { home, ctx, download, folder, link, service, commands: runner.commands };
}

describe("first start", () => {
  it("moves the AppImage under ~/Applications and sets it up as an app that updates from its releases", async () => {
    const { ctx, download, folder, link, service, commands, home } = fresh();
    const result = await setUpSelf(ctx, download, versionInfo.version);
    expect(result).toMatchObject({ state: "set_up", app: { id: "imageladen", activeVersion: tag } });
    const file = join(folder, `${tag}.AppImage`);
    expect(existsSync(download)).toBe(false);
    expect(existsSync(file)).toBe(true);
    expect(getInstalled(ctx.db, SELF.id)).toMatchObject({
      repo: "firsttris/imageladen",
      source: "github",
      mode: "auto",
    });

    const entry = readFileSync(
      join(home, ".local", "share", "applications", "imageladen-imageladen.desktop"),
      "utf8",
    );
    expect(entry).toContain(`Exec="${file}" open %f`);
    expect(entry).toContain(`Exec="${file}" open --updates`);
    expect(entry).toContain("MimeType=application/vnd.appimage;application/x-iso9660-appimage;");
    expect(entry).toContain("StartupWMClass=Imageladen\n");

    expect(readlinkSync(link)).toBe(file);
    expect(service()).toContain(`ExecStart="${link}" "update" "--scheduled"`);
    expect(commands[0]).toEqual(["systemctl", "--user", "enable", "imageladen-update.timer"]);
  });

  it("names the window as Chrome does under Wayland, so the taskbar shows Imageladen's icon", async () => {
    const { ctx, download, home } = fresh({ XDG_SESSION_TYPE: "wayland" });
    await setUpSelf(ctx, download, versionInfo.version);
    const entry = readFileSync(
      join(home, ".local", "share", "applications", "imageladen-imageladen.desktop"),
      "utf8",
    );
    expect(entry).toContain(`StartupWMClass=${WAYLAND_APP_ID}\n`);
    expect(entry.match(/StartupWMClass=/g)).toHaveLength(1);
  });

  it("changes nothing on a later start, also when the daily check was switched off", async () => {
    const { ctx, download, commands } = fresh();
    await setUpSelf(ctx, download, versionInfo.version);
    const before = commands.length;
    const again = join(ctx.paths.home, "Imageladen-copy.AppImage");
    writeFileSync(again, image);
    expect(await setUpSelf(ctx, again, versionInfo.version)).toMatchObject({ state: "managed" });
    expect(existsSync(again)).toBe(true);
    expect(commands.length).toBe(before);
  });

  it("leaves a laden that belongs to something else alone and starts the timer from the file", async () => {
    const { ctx, download, folder, link, service } = fresh();
    mkdirSync(join(ctx.paths.home, ".local", "bin"), { recursive: true });
    writeFileSync(link, "#!/bin/sh\necho another laden\n");
    await setUpSelf(ctx, download, versionInfo.version);
    expect(lstatSync(link).isSymbolicLink()).toBe(false);
    expect(service()).toContain(`ExecStart="${join(folder, `${tag}.AppImage`)}"`);
  });
});

describe("first start that fails", () => {
  it("leaves the AppImage where the user put it when it cannot be set up", async () => {
    const { ctx, download, folder } = fresh();
    const lock = acquireLock(join(ctx.paths.data, "locks"), SELF.id);
    const result = await setUpSelf(ctx, download, versionInfo.version);
    lock?.release();
    expect(result).toMatchObject({ ok: false, code: "busy" });
    expect(existsSync(download)).toBe(true);
    expect(existsSync(join(folder, `${tag}.AppImage`))).toBe(false);
  });

  it("keeps the file when the started AppImage is already in its place under the other name of the home folder", async () => {
    const { ctx, folder, home } = fresh();
    const placed = join(folder, `${tag}.AppImage`);
    mkdirSync(folder, { recursive: true });
    writeFileSync(placed, image, { mode: 0o755 });
    // Started as /var/home/… while HOME says /home/… (Fedora Atomic), and setting it up fails
    const alias = `${home}-alias`;
    symlinkSync(home, alias);
    const lock = acquireLock(join(ctx.paths.data, "locks"), SELF.id);
    const result = await setUpSelf(
      ctx,
      join(alias, "Applications", SELF.id, `${tag}.AppImage`),
      versionInfo.version,
    );
    lock?.release();
    expect(result).toMatchObject({ ok: false, code: "busy" });
    expect(existsSync(placed)).toBe(true);
  });

  it("answers busy, without throwing, when a second start at the same moment finds the file already moved", async () => {
    const { ctx, download, folder } = fresh();
    // The first start has moved the download and not yet recorded the app
    mkdirSync(folder, { recursive: true });
    renameSync(download, join(folder, `${tag}.AppImage`));
    const result = await setUpSelf(ctx, download, versionInfo.version);
    expect(result).toMatchObject({ ok: false, code: "busy" });
    expect(existsSync(join(folder, `${tag}.AppImage`))).toBe(true);
  });
});

describe("self-update", () => {
  it("moves the link to the new version, and takes it away with the app", async () => {
    const { ctx, download, folder, link } = fresh();
    const set = await setUpSelf(ctx, download, versionInfo.version);
    if ("ok" in set) throw new Error(set.code);
    const next = join(folder, "v99.0.0.AppImage");
    writeFileSync(next, image);
    followSelf(ctx, {
      ...set.app,
      activeVersion: "v99.0.0",
      versions: [...set.app.versions, { ...firstVersion(set.app), version: "v99.0.0", file: next }],
    });
    expect(readlinkSync(link)).toBe(next);
    expect(remove(ctx, SELF.id)).toMatchObject({ id: SELF.id });
    expect(existsSync(link)).toBe(false);
  });

  it("moves its own link when HOME names the home folder by its other path, as /home and /var/home on Fedora Atomic", async () => {
    const { ctx, download, folder, link, home } = fresh();
    const set = await setUpSelf(ctx, download, versionInfo.version);
    if ("ok" in set) throw new Error(set.code);
    // The same home under a second name: the link and the record name the first, HOME now the second
    const alias = `${home}-alias`;
    symlinkSync(home, alias);
    const aliased = createContext({ env: { HOME: alias }, run: fakeRunner().run });
    const next = join(folder, "v99.0.0.AppImage");
    writeFileSync(next, image);
    followSelf(aliased, {
      ...set.app,
      activeVersion: "v99.0.0",
      versions: [...set.app.versions, { ...firstVersion(set.app), version: "v99.0.0", file: next }],
    });
    expect(readlinkSync(link)).toBe(next);
    expect(remove(aliased, SELF.id)).toMatchObject({ id: SELF.id });
    expect(existsSync(link)).toBe(false);
  });

  it("rewrites the timer with the new file when the name laden is taken", async () => {
    const { ctx, download, folder, link, service } = fresh();
    mkdirSync(join(ctx.paths.home, ".local", "bin"), { recursive: true });
    symlinkSync("/usr/bin/true", link);
    const set = await setUpSelf(ctx, download, versionInfo.version);
    if ("ok" in set) throw new Error(set.code);
    const next = join(folder, "v99.0.0.AppImage");
    followSelf(ctx, {
      ...set.app,
      activeVersion: "v99.0.0",
      versions: [{ ...firstVersion(set.app), version: "v99.0.0", file: next }],
    });
    expect(service()).toContain(`ExecStart="${next}"`);
    expect(readlinkSync(link)).toBe("/usr/bin/true");
  });
});

describe("own image", () => {
  it("is the AppImage this program runs from, not one that started it, and only while it exists", () => {
    const { download } = fresh();
    expect(ownImage({ APPIMAGE: download, APPDIR: "/tmp/.mount_x" }, "/tmp/.mount_x/usr/bin/laden")).toBe(
      download,
    );
    expect(
      ownImage({ APPIMAGE: download, APPDIR: "/tmp/.mount_term" }, "/tmp/.mount_x/usr/bin/laden"),
    ).toBeUndefined();
    expect(ownImage({ APPIMAGE: "/nowhere.AppImage" }, "/x")).toBeUndefined();
    expect(ownImage({}, "/x")).toBeUndefined();
  });
});

function firstVersion<V>(app: { versions: V[] }): V {
  const [first] = app.versions;
  if (!first) throw new Error("no version");
  return first;
}
