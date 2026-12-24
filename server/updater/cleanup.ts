import { rmSync } from "node:fs";
import { dirname, join } from "node:path";
import { type InstalledApp, oldVersions, pinnedVersion } from "../../shared/installed.ts";
import type { Context } from "../context.ts";
import { deltaPartOf } from "../installer/delta/index.ts";
import { type Failure, fail } from "../installer/index.ts";
import { acquireLock } from "../installer/lock.ts";
import { deleteVersion, getInstalled } from "../registry/index.ts";

/** The versions cleanup keeps: the active one, the previous one (activated last before it) and the pinned one */
export function keptVersions(app: InstalledApp): Set<string> {
  const when = (version: InstalledApp["versions"][number]) => version.activatedAt ?? version.installedAt;
  const [previous] = app.versions
    .filter((version) => version.version !== app.activeVersion)
    .sort((a, b) => when(b).localeCompare(when(a)));
  const pinned = pinnedVersion(app);
  return new Set([app.activeVersion, previous?.version, pinned].filter((version) => version !== undefined));
}

/** Deletes versions with their records and answers the files; undefined while another process changes the app */
function deleteVersions(ctx: Context, app: InstalledApp, versions: InstalledApp["versions"]) {
  const lock = acquireLock(join(ctx.paths.data, "locks"), app.id);
  if (!lock) return undefined;
  try {
    // Left when an update was killed while it ran
    for (const { file } of app.versions) rmSync(deltaPartOf(dirname(file), app.id), { force: true });
    return versions.map((version) => {
      rmSync(version.file, { force: true });
      rmSync(`${version.file}.part`, { force: true });
      deleteVersion(ctx.db, app.id, version.version);
      return version.file;
    });
  } finally {
    lock.release();
  }
}

/** Deletes the versions the rule does not keep, after an update or a switch; returns the files deleted */
export function cleanup(ctx: Context, id: string): string[] {
  const app = getInstalled(ctx.db, id);
  if (!app) return [];
  const keep = keptVersions(app);
  const old = app.versions.filter((version) => !keep.has(version.version));
  return deleteVersions(ctx, app, old) ?? [];
}

export type Dropped = { app: InstalledApp; removed: string[]; freed: number };

/** Deletes the previous version too, at the user's request, to free its space; it can be downloaded again */
export function dropOldVersions(ctx: Context, id: string): Dropped | Failure {
  const app = getInstalled(ctx.db, id);
  if (!app) return fail("not_installed", { app: id });
  const old = oldVersions(app);
  const removed = deleteVersions(ctx, app, old);
  if (!removed) return fail("busy", { app: id });
  return { app: getInstalled(ctx.db, id) ?? app, removed, freed: sizeOf(old) };
}

const sizeOf = (versions: InstalledApp["versions"]) =>
  versions.reduce((sum, version) => sum + version.size, 0);
