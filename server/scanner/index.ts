import { readdirSync, realpathSync, statSync } from "node:fs";
import { basename, join } from "node:path";
import type { CatalogEntry } from "../../shared/catalog.ts";
import type { ScanItem } from "../../shared/scan.ts";
import { isAppImage } from "../assets/index.ts";
import { findByRepo, getEntry } from "../catalog/index.ts";
import type { Context } from "../context.ts";
import { listInstalled } from "../registry/index.ts";
import { readSettings } from "../settings/index.ts";
import { parseUpdateInfo, readUpdateInfo } from "./update-info.ts";

/**
 * Finds AppImages Imageladen does not manage yet (PLAN.md, module `scanner`): in the folders of the setting
 * `scanFolders` (`~/Downloads` by default) and in `~/Applications`, one folder deep there, files ending in
 * `.AppImage`. The repository comes from the embedded update information, else from a catalog app whose id
 * the file name starts with.
 */

const ARCH_WORDS = new Set([
  "x86",
  "x86_64",
  "amd64",
  "x64",
  "aarch64",
  "arm64",
  "armhf",
  "i686",
  "linux",
  "linux64",
]);

/** The leading words of a file name before the version or the architecture: `Bruno_1.2.3_x86_64` → `bruno` */
export function nameStem(fileName: string): string[] {
  const words = fileName.replace(/\.appimage$/i, "").split(/[-_ .]+/);
  // A version word is all digits (`2` of `2.3.0`, `v2`); `0ad` or `v2rayN` are names
  const end = words.findIndex((word) => /^v?\d+$/i.test(word) || ARCH_WORDS.has(word.toLowerCase()));
  return words.slice(0, end === -1 ? words.length : end).map((word) => word.toLowerCase());
}

/** The first dotted number in the file name, with what directly belongs to it: `App-v2.1.0-beta.1-x86_64` → `2.1.0-beta.1` */
export function versionOf(fileName: string): string | undefined {
  const match = /(?:^|[-_ ])v?(\d+(?:\.\d+)+(?:-(?:alpha|beta|rc)[.\d]*)?)(?=[-_ .]|$)/i.exec(
    fileName.replace(/\.appimage$/i, ""),
  );
  return match?.[1];
}

/** The catalog app a file belongs to: by its repository when it names one, else by the words its name starts with */
export function matchCatalog(ctx: Context, fileName: string, repo?: string): CatalogEntry | undefined {
  if (repo) return findByRepo(ctx.db, repo);
  const stem = nameStem(fileName);
  if (stem.length === 0) return undefined;
  return getEntry(ctx.db, stem.join("-")) ?? getEntry(ctx.db, stem.join(""));
}

function appImagesIn(folder: string, depth: number): string[] {
  const entries = (() => {
    try {
      return readdirSync(folder, { withFileTypes: true });
    } catch {
      return [];
    }
  })();
  return entries.flatMap((entry) => {
    const path = join(folder, entry.name);
    if (entry.isDirectory() && depth > 0 && !entry.name.startsWith(".")) return appImagesIn(path, depth - 1);
    return entry.isFile() && isAppImage(entry.name) ? [path] : [];
  });
}

/** What one file is: its update information, repository, catalog app and version */
export function describeFile(ctx: Context, path: string): ScanItem {
  const name = basename(path);
  const stat = statSync(path);
  const updateInfo = readUpdateInfo(path) ?? null;
  const fromInfo = updateInfo ? parseUpdateInfo(updateInfo).repo : undefined;
  const entry = matchCatalog(ctx, name, fromInfo);
  return {
    path,
    name,
    size: stat.size,
    modifiedAt: stat.mtime.toISOString(),
    updateInfo,
    repo: fromInfo ?? entry?.repo ?? null,
    app: entry ? { id: entry.id, name: entry.name } : null,
    version: versionOf(name) ?? null,
    duplicate: null,
  };
}

/**
 * A file's path with its links resolved, so one file is one file under every name it has: on Fedora Atomic and
 * other image-based systems /home is a link to /var/home, and HOME may be either. The path as given when it
 * cannot be resolved.
 */
export function canonical(path: string): string {
  try {
    return realpathSync(path);
  } catch {
    return path;
  }
}

/** The files the installed apps hold, by their resolved paths */
export const heldFiles = (ctx: Context): Set<string> =>
  new Set(listInstalled(ctx.db).flatMap((app) => app.versions.map((version) => canonical(version.file))));

/**
 * The AppImages in the scanned folders that no installed app holds. Folders can overlap, as the install folder in
 * ~/Applications, or be one folder under two paths, so a file is listed once, under the name it was first found by
 */
export function scan(ctx: Context, folders = defaultFolders(ctx)): ScanItem[] {
  const held = heldFiles(ctx);
  const found = new Map<string, string>();
  for (const path of folders.flatMap((folder) => appImagesIn(folder.path, folder.depth))) {
    const real = canonical(path);
    if (!held.has(real) && !found.has(real)) found.set(real, path);
  }
  return [...found.values()].map((path) => describeFile(ctx, path));
}

/** The folders of the setting `scanFolders` (top level), ~/Applications and the install folder, one folder deep */
export const defaultFolders = (ctx: Context) => [
  ...readSettings(ctx.db, ctx.paths.home).scanFolders.map((path) => ({ path, depth: 0 })),
  ...[...new Set([ctx.paths.applications, readSettings(ctx.db, ctx.paths.home).installFolder])].map(
    (path) => ({
      path,
      depth: 1,
    }),
  ),
];
