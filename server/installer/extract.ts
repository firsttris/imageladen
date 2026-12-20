import { spawn } from "node:child_process";
import { existsSync, lstatSync, mkdtempSync, readFileSync, readlinkSync, rmSync } from "node:fs";
import { join, posix } from "node:path";
import { entryValue, parseDesktop } from "./desktop.ts";

/**
 * Reads the start menu entry and the icon out of an AppImage with its own `--appimage-extract <pattern>`
 * (PLAN.md, module `installer`). Only the few files needed are extracted, into a temporary folder. Where to find
 * them follows the AppImage specification: one `.desktop` file in the root, icons below
 * `usr/share/icons/hicolor` named as `Icon=` says, else `<Icon>.png|svg` in the root, else `.DirIcon`.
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

/** A file inside squashfs-root, following symbolic links that stay inside it (.DirIcon often is one) */
function readInside(root: string, path: string, hops = 5): Uint8Array | undefined {
  const full = join(root, path);
  if (!full.startsWith(root) || !existsSync(full) || hops === 0) return undefined;
  const stat = lstatSync(full);
  if (stat.isSymbolicLink()) {
    const target = readlinkSync(full);
    const next = target.startsWith("/") ? target.slice(1) : posix.join(posix.dirname(path), target);
    return readInside(root, posix.normalize(next), hops - 1);
  }
  return stat.isFile() ? new Uint8Array(readFileSync(full)) : undefined;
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

export async function extract(file: string, workDir: string, timeoutMs = 30_000): Promise<Extracted> {
  const dir = mkdtempSync(join(workDir, "extract-"));
  try {
    const root = join(dir, "squashfs-root");
    const run = (pattern: string) => runExtract(file, pattern, dir, timeoutMs);
    if (!(await run("*.desktop"))) return {};
    const desktopName = existsSync(root)
      ? new Bun.Glob("*.desktop").scanSync({ cwd: root, onlyFiles: false }).next().value
      : undefined;
    const desktop = desktopName ? new TextDecoder().decode(readInside(root, desktopName)) : undefined;
    const iconName = desktop ? entryValue(parseDesktop(desktop), "Desktop Entry", "Icon") : undefined;
    const candidates =
      iconName && !iconName.includes("/")
        ? [
            ...SIZES.flatMap((size) => [
              `usr/share/icons/hicolor/${size}/apps/${iconName}.svg`,
              `usr/share/icons/hicolor/${size}/apps/${iconName}.png`,
            ]),
            `${iconName}.svg`,
            `${iconName}.png`,
          ]
        : [];
    if (iconName) await run(`usr/share/icons/hicolor/*/apps/${iconName}.*`);
    if (iconName) await run(`${iconName}.*`);
    await run(".DirIcon");
    // existsSync follows the link, whose target is not extracted yet; lstat looks at the link itself
    const dirIcon = join(root, ".DirIcon");
    const linked = lstatSync(dirIcon, { throwIfNoEntry: false })?.isSymbolicLink()
      ? readlinkSync(dirIcon)
      : undefined;
    if (linked) await run(linked.replace(/^\//, ""));
    const icon = [...candidates, ".DirIcon"]
      .map((path) => readInside(root, path))
      .flatMap((data) => {
        const kind = data && kindOf(data);
        return data && kind ? [{ data, kind }] : [];
      })[0];
    return { desktop, icon };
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
