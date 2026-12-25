import { spawn } from "node:child_process";
import { existsSync, lstatSync, mkdtempSync, readFileSync, readlinkSync, rmSync } from "node:fs";
import { join, posix } from "node:path";
import { elfEnd, withFile } from "../appimage/elf.ts";
import { type Files, openSquashfs } from "../appimage/squashfs.ts";
import { hasRoom } from "../files.ts";
import { entryValue, parseDesktop } from "./desktop.ts";

/**
 * Reads the start menu entry and the icon out of an AppImage (PLAN.md, module `installer`): from its SquashFS image
 * without running it (`server/appimage`), else, for the formats that cannot be read here (type 1, DwarFS), with its own
 * `--appimage-extract <pattern>` into a temporary folder. Where to find them follows the AppImage specification: one
 * `.desktop` file in the root, icons below `usr/share/icons/hicolor` named as `Icon=` says (Icon Theme
 * Specification: the largest size, `scalable` first), else `<Icon>.png|svg` in the root, else `.DirIcon`, else a
 * picture in the root named like the desktop file. The runtime's patterns do not let `*` cross a `/` and extract a
 * link without its target, so links in the root (linuxdeploy links the desktop file to `usr/share/applications`) are
 * followed by extracting their targets.
 */

export type Extracted = { desktop?: string; icon?: { data: Uint8Array; kind: "png" | "svg" } };

/** Type 1 and 2 carry `AI` and the type at offset 8 (AppImage specification, "Image format") */
export function appImageType(head: Uint8Array): 1 | 2 | undefined {
  if (head[8] !== 0x41 || head[9] !== 0x49) return undefined;
  return head[10] === 1 ? 1 : head[10] === 2 ? 2 : undefined;
}

/** Runs the AppImage with a clean environment, so no setting of ours (a token, say) reaches it */
function runExtract(file: string, pattern: string, cwd: string, timeoutMs: number): Promise<boolean> {
  return new Promise((resolve) => {
    // A file the kernel cannot run (ENOEXEC) throws right away in Bun instead of emitting "error"
    const child = (() => {
      try {
        return spawn(file, ["--appimage-extract", pattern], {
          cwd,
          stdio: "ignore",
          env: { PATH: process.env.PATH ?? "/usr/bin:/bin", HOME: cwd, LANG: "C.UTF-8" },
        });
      } catch {
        return undefined;
      }
    })();
    if (!child) return resolve(false);
    const timer = setTimeout(() => child.kill("SIGKILL"), timeoutMs);
    child.on("error", () => resolve(false));
    child.on("close", (code) => {
      clearTimeout(timer);
      resolve(code === 0);
    });
  });
}

/**
 * Where a link inside squashfs-root leads, relative to the root; undefined for an absolute target (it names the
 * build machine, as linuxdeploy's `.DirIcon` can) or one that leaves the image
 */
function linkTarget(root: string, path: string): string | undefined {
  const target = readlinkSync(join(root, path));
  if (target.startsWith("/")) return undefined;
  const next = posix.normalize(posix.join(posix.dirname(path), target));
  return next.startsWith("../") || next === ".." ? undefined : next;
}

const isLink = (root: string, path: string) =>
  lstatSync(join(root, path), { throwIfNoEntry: false })?.isSymbolicLink() ?? false;

/** A file inside squashfs-root, following symbolic links that stay inside it (.DirIcon often is one) */
function readInside(root: string, path: string, hops = 5): Uint8Array | undefined {
  const full = join(root, path);
  if (!full.startsWith(root) || !existsSync(full) || hops === 0) return undefined;
  if (isLink(root, path)) {
    const next = linkTarget(root, path);
    return next === undefined ? undefined : readInside(root, next, hops - 1);
  }
  return lstatSync(full).isFile() ? new Uint8Array(readFileSync(full)) : undefined;
}

const SIZES = [
  "scalable",
  "1024x1024",
  "512x512",
  "256x256",
  "192x192",
  "128x128",
  "96x96",
  "64x64",
  "48x48",
  "32x32",
];

const kindOf = (data: Uint8Array): "png" | "svg" | undefined => {
  if (data[0] === 0x89 && data[1] === 0x50 && data[2] === 0x4e && data[3] === 0x47) return "png";
  const start = new TextDecoder().decode(data.slice(0, 512));
  return /<svg[\s>]/i.test(start) ? "svg" : undefined;
};

type Run = (pattern: string) => Promise<boolean>;

/** Extracts the targets of a link in the root, hop by hop, as the runtime extracts a link without its target */
async function followLinks(root: string, path: string, run: Run, hops = 5): Promise<void> {
  if (hops === 0 || !isLink(root, path)) return;
  const next = linkTarget(root, path);
  if (next === undefined || !(await run(next))) return;
  await followLinks(root, next, run, hops - 1);
}

const IMAGE_PATTERN = (name: string) => [`${name}.svg`, `${name}.png`];

/** The files that may hold the icon, best first: by `Icon=`, `.DirIcon`, then named like the desktop file */
function iconCandidates(iconName: string | undefined, entryBase: string | undefined): string[] {
  const named = iconName
    ? [
        ...SIZES.flatMap((size) => IMAGE_PATTERN(`usr/share/icons/hicolor/${size}/apps/${iconName}`)),
        ...IMAGE_PATTERN(iconName),
      ]
    : [];
  return [...named, ".DirIcon", ...(entryBase ? IMAGE_PATTERN(entryBase) : [])];
}

/** The desktop file in the root, its link followed; undefined when the file does not extract at all */
async function readEntry(root: string, run: Run) {
  if (!(await run("*.desktop"))) return undefined;
  const desktopName: string | undefined = existsSync(root)
    ? new Bun.Glob("*.desktop").scanSync({ cwd: root, onlyFiles: false }).next().value
    : undefined;
  if (!desktopName) return {};
  await followLinks(root, desktopName, run);
  const data = readInside(root, desktopName);
  return { desktopName, desktop: data ? new TextDecoder().decode(data) : undefined };
}

const pickIcon = (read: Files["file"], candidates: string[]) =>
  candidates
    .values()
    .map((path) => {
      const data = read(path);
      const kind = data && kindOf(data);
      return data && kind ? { data, kind } : undefined;
    })
    .find((icon) => icon !== undefined);

/** The name in `Icon=`, unless it is a path */
function iconNameOf(desktop: string | undefined): string | undefined {
  const name = desktop ? entryValue(parseDesktop(desktop), "Desktop Entry", "Icon") : undefined;
  return name?.includes("/") ? undefined : name;
}

const baseOf = (desktopName: string | undefined) => desktopName?.replace(/\.desktop$/, "");

/** Entry and icon as read from the image; undefined when this is no SquashFS we can read */
const readImage = (file: string): Extracted | undefined =>
  withFile(file, (reader) => {
    const start = elfEnd(reader);
    if (start === undefined) return undefined;
    const { names, file: read } = openSquashfs(reader, start);
    const desktopName = names.toSorted().find((name) => name.endsWith(".desktop") && !name.startsWith("."));
    const data = desktopName ? read(desktopName) : undefined;
    const desktop = data && new TextDecoder().decode(data);
    return { desktop, icon: pickIcon(read, iconCandidates(iconNameOf(desktop), baseOf(desktopName))) };
  });

export const extract = async (file: string, workDir: string, timeoutMs = 30_000): Promise<Extracted> =>
  readImage(file) ?? (await extractByRunning(file, workDir, timeoutMs));

/** An extraction that ends with less than this has probably been cut off */
const ROOM_LEFT = 64 * 1024;

async function extractByRunning(file: string, workDir: string, timeoutMs: number): Promise<Extracted> {
  const dir = mkdtempSync(join(workDir, "extract-"));
  try {
    const root = join(dir, "squashfs-root");
    const run: Run = (pattern) => runExtract(file, pattern, dir, timeoutMs);
    const entry = await readEntry(root, run);
    if (!entry) return {};
    const { desktopName, desktop } = entry;
    const named = iconNameOf(desktop);
    const base = baseOf(desktopName);
    if (named) await run(`usr/share/icons/hicolor/*/apps/${named}.*`);
    for (const pattern of new Set([named && `${named}.*`, ".DirIcon", base && `${base}.*`]))
      if (pattern) await run(pattern);
    const candidates = iconCandidates(named, base);
    for (const path of candidates.filter((item) => !item.includes("/"))) await followLinks(root, path, run);
    // Without room the AppImage writes half of its icon and may not say so
    if (!hasRoom(workDir, ROOM_LEFT)) throw Object.assign(new Error("no space left"), { code: "ENOSPC" });
    return { desktop, icon: pickIcon((path) => readInside(root, path), candidates) };
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

/** Width and height of a PNG from its IHDR chunk */
export function pngSize(data: Uint8Array): number | undefined {
  if (kindOf(data) !== "png" || data.length < 24) return undefined;
  const view = new DataView(data.buffer, data.byteOffset, data.byteLength);
  const width = view.getUint32(16);
  return width === view.getUint32(20) ? width : Math.max(width, view.getUint32(20));
}

const THEME_SIZES = [16, 22, 24, 32, 48, 64, 96, 128, 192, 256, 512];

/** The hicolor folder for an icon: `scalable` for SVG, else the nearest size the theme knows */
export function iconFolder(icon: NonNullable<Extracted["icon"]>): string {
  if (icon.kind === "svg") return "scalable";
  const size = pngSize(icon.data) ?? 256;
  const fit = THEME_SIZES.find((known) => known >= size) ?? 512;
  return `${fit}x${fit}`;
}
