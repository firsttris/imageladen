import { existsSync, mkdirSync, rmSync, statSync } from "node:fs";
import { basename, dirname, join } from "node:path";
import type { Category } from "../../shared/catalog.ts";
import type { InstalledApp, Progress } from "../../shared/installed.ts";
import { findByRepo, getEntry } from "../catalog/index.ts";
import type { Context } from "../context.ts";
import { moveFile } from "../files.ts";
import { entryValue, parseDesktop } from "../installer/desktop.ts";
import { extract } from "../installer/extract.ts";
import { makeFolder } from "../installer/folder.ts";
import { diskFull, type Failure, fail, parseAppRef, repoId, setUp, versionPath } from "../installer/index.ts";
import { acquireLock } from "../installer/lock.ts";
import { chooseName, titleOf } from "../installer/name.ts";
import { releaseOfDigest } from "../installer/recognise.ts";
import { sha256 } from "../installer/sha256.ts";
import { canonical } from "../paths.ts";
import { getInstalled, recordInstall } from "../registry/index.ts";
import { readSettings } from "../settings/index.ts";
import { installedTwin } from "./duplicates.ts";
import { describeFile, nameStem } from "./index.ts";
import { hasAppImageMagic } from "./update-info.ts";

/**
 * Adopting an AppImage that is already on disk (PLAN.md, module `scanner`): it moves to
 * `~/Applications/<id>/<version>.AppImage`, gets its start menu entry and, when the repository is known,
 * updates like any other app. Without a repository it is a `local` app that is never updated.
 */

const REPO = /^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/;
/** An id names a folder in ~/Applications and the desktop file: no separators, no leading dot (`.`, `..`) */
const ID = /^[A-Za-z0-9_][A-Za-z0-9._-]*$/;

export type AdoptOptions = { repo?: string; id?: string; version?: string };

export type AdoptPlan = {
  path: string;
  id: string;
  /** Taken when the AppImage's own entry names none and the app is not recorded yet (`chooseName`) */
  name: string;
  repo: string;
  source: InstalledApp["source"];
  category: Category;
  /** Null when the file name carries none: the entry inside the AppImage is asked when adopting */
  version: string | null;
  /**
   * The version came from the file name, not from the user: a release of the repository whose file has the same
   * digest names it better (PLAN.md, "Recognising an AppImage by its digest")
   */
  guessed?: boolean;
  /** The place it goes to, where that is not the app's to choose (Imageladen itself) */
  target?: string;
};

export function planAdopt(ctx: Context, path: string, options: AdoptOptions = {}): AdoptPlan | Failure {
  if (!existsSync(path) || !statSync(path).isFile()) return fail("not_found", { app: path });
  const item = describeFile(ctx, path);
  const repo = options.repo ? parseAppRef(options.repo) : (item.repo ?? undefined);
  if (repo !== undefined && !REPO.test(repo)) return fail("invalid_input", { repo });
  if (!item.updateInfo && !/\.appimage$/i.test(item.name) && !hasAppImageMagic(path))
    return fail("not_appimage", { path });
  if (item.incomplete) return fail("incomplete_file", { path });
  // A repository given with --repo is the user's word; the file name's catalog app does not override it
  const entry =
    (repo ? findByRepo(ctx.db, repo) : undefined) ??
    (item.app && !options.repo ? getEntry(ctx.db, item.app.id) : undefined);
  const stem = nameStem(item.name);
  const id =
    options.id ??
    entry?.id ??
    (repo ? repoId(ctx, repo) : stem.join("-").replace(/[^a-z0-9-]/g, "") || "app");
  if (!ID.test(id)) return fail("invalid_input", { id });
  return {
    path,
    id,
    name: entry?.name ?? (repo ? (repo.split("/")[1] ?? repo) : titleOf(stem) || id),
    repo: entry?.repo ?? repo ?? "",
    source: entry ? "catalog" : repo ? "github" : "local",
    category: entry?.category ?? "other",
    version: options.version ?? item.version,
    guessed: options.version === undefined,
  };
}

/** The version the AppImage's own entry names (`X-AppImage-Version`), for a file name without one */
async function embeddedVersion(ctx: Context, path: string): Promise<string | undefined> {
  const workDir = join(ctx.paths.data, "tmp");
  mkdirSync(workDir, { recursive: true });
  const { desktop } = await extract(path, workDir);
  return desktop ? entryValue(parseDesktop(desktop), "Desktop Entry", "X-AppImage-Version") : undefined;
}

/**
 * The version a file is adopted as: the one given, else the tag of the repository's release whose file has the
 * same digest, else the file name's, else the AppImage's own entry's
 */
async function versionOf(ctx: Context, plan: AdoptPlan, digest: string): Promise<string | undefined> {
  if (plan.version !== null && !plan.guessed) return plan.version;
  const release = plan.repo ? await releaseOfDigest(ctx, plan.repo, digest) : undefined;
  return release?.tag ?? plan.version ?? (await embeddedVersion(ctx, plan.path));
}

type Placed = AdoptPlan & { version: string; file: string; digest: string };

/** The app's entry and record for a file in its place */
async function record(
  ctx: Context,
  { id, name, category, version, file, digest, ...plan }: Placed,
  installed: InstalledApp | undefined,
  onProgress: (progress: Progress) => void,
): Promise<InstalledApp> {
  const target = { id, name: installed?.name ?? name, category, version, file };
  const app = await setUp(ctx, target, onProgress, ({ integration, entryName }) =>
    recordInstall(ctx.db, {
      id,
      name: chooseName(installed?.name, entryName, name),
      repo: plan.repo,
      source: plan.source,
      mode: readSettings(ctx.db, ctx.paths.home).defaultMode,
      ...integration,
      version: { version, file, asset: basename(plan.path), size: statSync(file).size, digest },
    }),
  );
  onProgress({ phase: "done", app: id, version });
  return app;
}

export async function adopt(
  ctx: Context,
  plan: AdoptPlan,
  onProgress: (progress: Progress) => void = () => {},
): Promise<InstalledApp | Failure> {
  const digest = await sha256(plan.path);
  const version = (await versionOf(ctx, plan, digest)) ?? "unknown";
  const lock = acquireLock(join(ctx.paths.data, "locks"), plan.id);
  if (!lock) return fail("busy", { app: plan.id });
  try {
    // Checked under the lock: two adopts of the same app must not both pass before either has recorded it
    const installed = getInstalled(ctx.db, plan.id);
    if (installed && installed.repo !== plan.repo)
      return fail("already_installed", { app: plan.id, version });
    const same = installed?.versions.find((item) => item.version === version);
    if (same && existsSync(same.file)) return fail("already_installed", { app: plan.id, version });
    // The same file under another name (Gear Lever's folder held two copies): left where it is, not a second app
    const twin = installedTwin(ctx, digest);
    if (twin)
      return fail("duplicate", {
        app: twin.app.id,
        name: twin.app.name,
        version: twin.version,
        path: plan.path,
      });
    const file = plan.target ?? versionPath(ctx, plan.id, version, { own: plan.path });
    if (!makeFolder(dirname(file))) return fail("folder_unavailable", { folder: dirname(file) });
    // In its place already, maybe under another name of the same folder
    const moves = canonical(plan.path) !== canonical(file);
    const moved = moves ? await moveFile(plan.path, file) : undefined;
    if (moved === "gone") return fail("not_found", { app: plan.path });
    try {
      return await record(ctx, { ...plan, version, file, digest }, installed, onProgress);
    } catch (error) {
      if (moved === "copied") rmSync(file, { force: true });
      // Back to where the user had it, unless something else is there by now
      if (moved === "moved" && !existsSync(plan.path)) await moveFile(file, plan.path);
      throw error;
    }
  } catch (error) {
    return diskFull(error);
  } finally {
    lock.release();
  }
}
