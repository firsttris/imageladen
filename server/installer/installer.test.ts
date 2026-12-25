import { existsSync, mkdtempSync, readdirSync, readFileSync, utimesSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import type { Fetcher } from "../github/http.ts";
import { download } from "./download.ts";
import { appImageType, extract, iconFolder, pngSize } from "./extract.ts";
import { acquireLock, takeOverStale } from "./lock.ts";
import { fakeAppImage, pngHeader, sha256Of } from "./testing.ts";

const temp = () => mkdtempSync(join(tmpdir(), "imageladen-installer-"));
const data = new TextEncoder().encode("0123456789".repeat(100));

describe("download", () => {
  it("resumes a part with a Range request and checks the whole file", async () => {
    const dir = temp();
    const file = join(dir, "a.AppImage");
    writeFileSync(`${file}.part`, data.slice(0, 400));
    writeFileSync(`${file}.part.from`, "u");
    const asked: string[] = [];
    const fetcher: Fetcher = async (_url, init) => {
      const range = (init?.headers as Record<string, string> | undefined)?.range ?? "";
      asked.push(range);
      return new Response(data.slice(400), { status: 206, headers: { "content-length": "600" } });
    };
    const result = await download({ url: "u", file, digest: sha256Of(data), fetcher });
    expect(asked).toEqual(["bytes=400-"]);
    expect(result).toEqual({ ok: true, digest: sha256Of(data), size: 1000 });
    expect(existsSync(`${file}.part`)).toBe(false);
    expect(existsSync(`${file}.part.from`)).toBe(false);
  });

  it("never resumes a part of another download", async () => {
    const dir = temp();
    const file = join(dir, "a.AppImage");
    writeFileSync(`${file}.part`, "from another asset");
    writeFileSync(`${file}.part.from`, "other");
    const asked: string[] = [];
    const fetcher: Fetcher = async (_url, init) => {
      asked.push((init?.headers as Record<string, string> | undefined)?.range ?? "");
      return new Response(data);
    };
    expect(await download({ url: "u", file, digest: null, fetcher })).toMatchObject({ ok: true, size: 1000 });
    expect(asked).toEqual([""]);
    expect(readFileSync(file)).toEqual(Buffer.from(data));
  });

  it("remembers where a kept part came from", async () => {
    const file = join(temp(), "a.AppImage");
    const fetcher: Fetcher = async () =>
      new Response(data.slice(0, 300), { headers: { "content-length": "1000" } });
    await download({ url: "u", file, digest: null, fetcher });
    expect(readFileSync(`${file}.part.from`, "utf8")).toBe("u");
  });

  it("starts over when the server ignores Range", async () => {
    const dir = temp();
    const file = join(dir, "a.AppImage");
    writeFileSync(`${file}.part`, "garbage");
    const result = await download({ url: "u", file, digest: null, fetcher: async () => new Response(data) });
    expect(result).toMatchObject({ ok: true, size: 1000 });
    expect(readFileSync(file)).toEqual(Buffer.from(data));
  });

  it("keeps the part when the connection ends early", async () => {
    const dir = temp();
    const file = join(dir, "a.AppImage");
    const fetcher: Fetcher = async () =>
      new Response(data.slice(0, 300), { headers: { "content-length": "1000" } });
    expect(await download({ url: "u", file, digest: null, fetcher })).toMatchObject({
      ok: false,
      code: "download_interrupted",
      received: 300,
    });
    expect(readFileSync(`${file}.part`).length).toBe(300);
  });

  it("starts over when the server refuses the range of a part that is already complete", async () => {
    const dir = temp();
    const file = join(dir, "a.AppImage");
    writeFileSync(`${file}.part`, data);
    writeFileSync(`${file}.part.from`, "u");
    const fetcher: Fetcher = async (_url, init) =>
      (init?.headers as Record<string, string> | undefined)?.range
        ? new Response("", { status: 416 })
        : new Response(data);
    expect(await download({ url: "u", file, digest: sha256Of(data), fetcher })).toMatchObject({
      ok: true,
      size: 1000,
    });
  });

  it("reports a refused download with its status", async () => {
    const result = await download({
      url: "u",
      file: join(temp(), "a"),
      digest: null,
      fetcher: async () => new Response("", { status: 404 }),
    });
    expect(result).toMatchObject({ ok: false, code: "download_interrupted", reason: "HTTP 404" });
  });
});

describe("lock", () => {
  it("lets one holder in at a time and takes over the lock of a process that is gone", () => {
    const dir = temp();
    const first = acquireLock(dir, "app");
    expect(first).toBeDefined();
    expect(acquireLock(dir, "app")).toBeUndefined();
    first?.release();
    expect(acquireLock(dir, "app")).toBeDefined();
    writeFileSync(join(dir, "stale.lock"), "2147483646");
    expect(acquireLock(dir, "stale")).toBeDefined();
    expect(readdirSync(dir).filter((name) => name.endsWith(".stale"))).toEqual([]);
  });

  it("leaves a live lock alone and moves a stale one aside", () => {
    const dir = temp();
    const live = join(dir, "live.lock");
    writeFileSync(live, String(process.pid));
    expect(takeOverStale(live)).toBe(false);
    expect(readFileSync(live, "utf8")).toBe(String(process.pid));
    const stale = join(dir, "stale.lock");
    writeFileSync(stale, "2147483646");
    expect(takeOverStale(stale, 1234)).toBe(true);
    expect(readdirSync(dir).sort()).toEqual(["live.lock"]);
  });

  it("is not fooled by a number that belongs to another process now", () => {
    const dir = temp();
    const put = (name: string, text: string) => writeFileSync(join(dir, `${name}.lock`), text);
    const parent = readFileSync(`/proc/${process.ppid}/stat`, "utf8").split(") ").at(-1)?.split(" ")[19];
    const boot = readFileSync("/proc/sys/kernel/random/boot_id", "utf8").trim();
    put("live", `${process.ppid} ${parent} ${boot}`);
    expect(acquireLock(dir, "live")).toBeUndefined();
    put("later", `${process.ppid} 1 ${boot}`);
    expect(acquireLock(dir, "later")).toBeDefined();
    put("restarted", `${process.ppid} ${parent} another-boot`);
    expect(acquireLock(dir, "restarted")).toBeDefined();
    // Written by an earlier version, before the computer started
    put("old", String(process.ppid));
    utimesSync(join(dir, "old.lock"), new Date(0), new Date(0));
    expect(acquireLock(dir, "old")).toBeDefined();
  });

  it("does not take over a lock that was just created and has no holder written yet", () => {
    // Another process between `openSync(file, "wx")` and `writeSync(fd, pid)`: the file exists but is empty
    const dir = temp();
    writeFileSync(join(dir, "app.lock"), "");
    expect(acquireLock(dir, "app", 4321)).toBeUndefined();
    // One left empty by a crash between the two steps is taken over once it is old
    const old = new Date(Date.now() - 60_000);
    utimesSync(join(dir, "app.lock"), old, old);
    expect(acquireLock(dir, "app", 4321)).toBeDefined();
  });
});

describe("extract", () => {
  it("reads the entry and the largest theme icon, following .DirIcon links", async () => {
    const dir = temp();
    const file = join(dir, "app.AppImage");
    writeFileSync(
      file,
      fakeAppImage({
        files: {
          "app.desktop": "[Desktop Entry]\nName=App\nIcon=app\n",
          "usr/share/icons/hicolor/64x64/apps/app.png": pngHeader(64),
          "usr/share/icons/hicolor/512x512/apps/app.png": pngHeader(512),
        },
      }),
      { mode: 0o755 },
    );
    const result = await extract(file, dir);
    expect(result.desktop).toContain("Name=App");
    expect(result.icon && pngSize(result.icon.data)).toBe(512);
  });

  it("falls back to .DirIcon, and gives nothing for a file that does not extract", async () => {
    const dir = temp();
    const file = join(dir, "app.AppImage");
    writeFileSync(
      file,
      fakeAppImage({
        files: { "app.desktop": "[Desktop Entry]\nName=App\n", "icon.png": pngHeader(256) },
        links: { ".DirIcon": "icon.png" },
      }),
      { mode: 0o755 },
    );
    expect((await extract(file, dir)).icon?.kind).toBe("png");
    const broken = join(dir, "broken.AppImage");
    writeFileSync(broken, "#!/bin/sh\nexit 1\n", { mode: 0o755 });
    expect(await extract(broken, dir)).toEqual({});
  });

  // The layout linuxdeploy gives, as in the official Epic Games Launcher v2 AppImage (2026-12-21)
  const linuxdeploy = (files: Record<string, string | Uint8Array>, links: Record<string, string> = {}) => {
    const file = join(temp(), "egl.AppImage");
    const entry = "[Desktop Entry]\nType=Application\nName=Epic Games Launcher\nIcon=EpicGamesLauncher\n";
    writeFileSync(
      file,
      fakeAppImage({
        files: { "usr/share/applications/epic-games-launcher.desktop": entry, ...files },
        links: {
          "epic-games-launcher.desktop": "usr/share/applications/epic-games-launcher.desktop",
          ".DirIcon":
            "/runner/_work/egl-v2/egl-v2/backend/target/release/bundle/appimage/epic-games-launcher.AppDir/epic-games-launcher.png",
          ...links,
        },
      }),
      { mode: 0o755 },
    );
    return file;
  };

  it("follows a desktop file linked into usr/share/applications and finds the largest theme icon", async () => {
    const file = linuxdeploy(
      {
        "usr/share/icons/hicolor/32x32/apps/EpicGamesLauncher.png": pngHeader(32),
        "usr/share/icons/hicolor/256x256/apps/EpicGamesLauncher.png": pngHeader(256),
        "epic-games-launcher.png": pngHeader(256),
      },
      { "EpicGamesLauncher.png": "usr/share/icons/hicolor/32x32/apps/EpicGamesLauncher.png" },
    );
    const result = await extract(file, temp());
    expect(result.desktop).toContain("Name=Epic Games Launcher");
    expect(result.icon && pngSize(result.icon.data)).toBe(256);
  });

  it("ignores a .DirIcon pointing outside the image and takes the picture named like the desktop file", async () => {
    expect(
      (await extract(linuxdeploy({ "epic-games-launcher.png": pngHeader(128) }), temp())).icon?.kind,
    ).toBe("png");
    expect((await extract(linuxdeploy({}), temp())).icon).toBeUndefined();
  });

  it("follows .DirIcon through several links inside the image, as in ES-DE", async () => {
    const file = join(temp(), "esde.AppImage");
    writeFileSync(
      file,
      fakeAppImage({
        files: {
          "usr/share/applications/org.es_de.frontend.desktop": "[Desktop Entry]\nName=ES-DE\nIcon=other\n",
          "usr/share/icons/hicolor/scalable/apps/org.es_de.frontend.svg":
            "<svg xmlns='http://www.w3.org/2000/svg'/>",
        },
        links: {
          "org.es_de.frontend.desktop": "usr/share/applications/org.es_de.frontend.desktop",
          ".DirIcon": "org.es_de.frontend.svg",
          "org.es_de.frontend.svg": "usr/share/icons/hicolor/scalable/apps/org.es_de.frontend.svg",
        },
      }),
      { mode: 0o755 },
    );
    const result = await extract(file, temp());
    expect(result.desktop).toContain("Name=ES-DE");
    expect(result.icon?.kind).toBe("svg");
  });

  it("knows type 1 and type 2 by their magic bytes", () => {
    const head = (type: number) => Uint8Array.from([0x7f, 0x45, 0x4c, 0x46, 2, 1, 1, 0, 0x41, 0x49, type]);
    expect(appImageType(head(1))).toBe(1);
    expect(appImageType(head(2))).toBe(2);
    expect(appImageType(new Uint8Array(16))).toBeUndefined();
  });

  it("files icons by size, SVG as scalable", () => {
    expect(iconFolder({ kind: "png", data: pngHeader(256) })).toBe("256x256");
    expect(iconFolder({ kind: "png", data: pngHeader(300) })).toBe("512x512");
    expect(iconFolder({ kind: "png", data: pngHeader(1024) })).toBe("512x512");
    expect(iconFolder({ kind: "svg", data: new Uint8Array() })).toBe("scalable");
  });
});
