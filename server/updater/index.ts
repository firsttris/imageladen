import { existsSync, rmSync } from "node:fs";
import { join } from "node:path";
import type { Release } from "../../shared/github.ts";
import {
  type InstalledApp,
  newerVersion,
  type Progress,
  pendingUpdate,
  pinnedVersion,
  type UpdateStatus,
} from "../../shared/installed.ts";
import { isNewer, pickRelease, sameTag, variantOf } from "../assets/index.ts";
import { lookupApp } from "../catalog/index.ts";
import type { Context } from "../context.ts";
import { fetchFeed, fetchReleases } from "../github/index.ts";
import { appFolder } from "../installer/folder.ts";
import {
  activate,
  type Failure,
  fail,
  type InstallOptions,
  install,
  type Plan,
  planFrom,
  versionFile,
} from "../installer/index.ts";
import { acquireLock } from "../installer/lock.ts";
import { deleteVersion, getInstalled, listInstalled, recordCheck, setPinned } from "../registry/index.ts";

/**
 * Updates, switching version, pinning and cleaning up (PLAN.md, module `updater`). The rule for old versions:
 * the active and the previous version stay on disk, the pinned one always; older ones are downloaded again
 * when needed.
 */

export { isNewer, sameTag };

/** The versions cleanup keeps: the active one, the previous one (activated last before it) and the pinned one */
export function keptVersions(app: InstalledApp): Set<string> {
  const when = (version: InstalledApp["versions"][number]) => version.activatedAt ?? version.installedAt;
  const [previous] = app.versions
    .filter((version) => version.version !== app.activeVersion)
    .sort((a, b) => when(b).localeCompare(when(a)));
  const pinned = pinnedVersion(app);
  return new Set([app.activeVersion, previous?.version, pinned].filter((version) => version !== undefined));
}

/** Deletes the versions the rule does not keep, with their records; returns the files deleted */
export function cleanup(ctx: Context, id: string): string[] {
  const app = getInstalled(ctx.db, id);
  if (!app) return [];
  const keep = keptVersions(app);
  const lock = acquireLock(join(ctx.paths.data, "locks"), id);
  if (!lock) return [];
  try {
    return app.versions
      .filter((version) => !keep.has(version.version))
      .map((version) => {
        rmSync(version.file, { force: true });
        rmSync(`${version.file}.part`, { force: true });
        deleteVersion(ctx.db, id, version.version);
        return version.file;
      });
  } finally {
    lock.release();
  }
}

/**
 * What settles a release with several files for this machine: the choice remembered for the app, else the
 * installed file's name with its version taken out. A remembered choice that matches no file or several is not
 * replaced by a guess; the release stays ambiguous and the user is asked.
 */
export function variantFor(app: InstalledApp): string | undefined {
  if (app.assetChoice !== null) return app.assetChoice;
  const active = app.versions.find((version) => version.version === app.activeVersion);
  return active ? variantOf(active.asset, active.version) : undefined;
}

const appRefOf = (ctx: Context, app: InstalledApp) =>
  lookupApp(ctx.db, app.source === "catalog" ? app.id : app.repo);

/** The plan for a version of an installed app; an ambiguous file is settled by `variantFor` */
function planVersion(
  ctx: Context,
  app: InstalledApp,
  releases: Release[],
  options: InstallOptions,
): Plan | Failure {
  const ref = appRefOf(ctx, app);
  if (!ref) return fail("not_found", { app: app.id });
  const plan = planFrom(ctx, ref, releases, { ...options, variant: variantFor(app) });
  if ("ok" in plan) return plan;
  // The id stays the installed one, also for a repository whose name became a catalog id since
  return {
    ...plan,
    id: app.id,
    name: app.name,
    file: join(appFolder(ctx, app.id), versionFile(plan.release.tag)),
  };
}

type Found = { latest: string | null; newer: boolean; releases?: Release[] };

/**
 * The newest version of an app. Without a token the feed comes first and costs no API request; the API is
 * asked only when the feed shows another version than the active one, to get the files.
 */
async function newest(ctx: Context, app: InstalledApp): Promise<Found | Failure> {
  // An app adopted without a repository has nowhere to look
  if (app.repo === "") return { latest: null, newer: false };
  if (!ctx.github.token()) {
    const [top] = (await fetchFeed(ctx.github, app.repo)) ?? [];
    if (top && sameTag(top.tag, app.activeVersion)) return { latest: app.activeVersion, newer: false };
  }
  const result = await fetchReleases(ctx.github, app.repo);
  if (!result.ok)
    return fail(
      result.code,
      result.code === "rate_limited" && result.reset ? { reset: result.reset } : undefined,
    );
  const { releases, source } = result.value;
  const tags = releases.map((release) => release.tag);
  if (source === "feed") {
    const latest = releases.find((release) => !release.prerelease)?.tag ?? null;
    return { latest, newer: isNewer(tags, latest, app.activeVersion) };
  }
  const chosen = pickRelease(releases, { pattern: appRefOf(ctx, app)?.entry?.assetPattern });
  const latest = chosen && "pick" in chosen ? chosen.release.tag : null;
  return { latest, newer: isNewer(tags, latest, app.activeVersion), releases };
}

const statusOf = (app: InstalledApp, error?: string): UpdateStatus => ({
  app: app.id,
  current: app.activeVersion,
  latest: newerVersion(app) ?? null,
  available: pendingUpdate(app) !== undefined,
  pinned: pinnedVersion(app) !== undefined,
  ...(error ? { error } : {}),
});

export type CheckOptions = { ids?: string[]; maxAgeMs?: number; now?: number };

/**
 * Checks the installed apps (or the ones named) for newer versions and stores what it finds. An app checked
 * within `maxAgeMs` keeps its stored answer, so opening the interface does not cost requests.
 */
export async function checkUpdates(ctx: Context, options: CheckOptions = {}): Promise<UpdateStatus[]> {
  const { ids, maxAgeMs, now = Date.now() } = options;
  const apps = listInstalled(ctx.db).filter((app) => !ids || ids.includes(app.id));
  const statuses: UpdateStatus[] = [];
  for (const app of apps) {
    const fresh =
      maxAgeMs !== undefined && app.checkedAt !== null && now - Date.parse(app.checkedAt) < maxAgeMs;
    if (fresh) {
      statuses.push(statusOf(app));
      continue;
    }
    const found = await newest(ctx, app);
    if ("ok" in found) {
      statuses.push(statusOf(app, found.code));
      continue;
    }
    recordCheck(ctx.db, app.id, found.newer ? found.latest : app.activeVersion, now);
    const checked = getInstalled(ctx.db, app.id);
    if (checked) statuses.push(statusOf(checked));
  }
  return statuses;
}

export type Updated = { app: InstalledApp; from: string; to: string | null; removed: string[] };

/** What `update` would do: the plan, or null when the app is up to date */
export async function planUpdate(
  ctx: Context,
  id: string,
  options: InstallOptions = {},
): Promise<Plan | null | Failure> {
  const app = getInstalled(ctx.db, id);
  if (!app) return fail("not_installed", { app: id });
  const pinned = pinnedVersion(app);
  if (pinned) return fail("pinned", { app: id, version: pinned });
  const found = await newest(ctx, app);
  if ("ok" in found) return found;
  recordCheck(ctx.db, id, found.newer ? found.latest : app.activeVersion);
  if (!found.newer || found.latest === null) return null;
  if (!found.releases) return fail("rate_limited");
  return planVersion(ctx, app, found.releases, { ...options, version: found.latest });
}

/** Installs the newest version next to the running one, switches the entry to it and cleans up */
export async function update(
  ctx: Context,
  id: string,
  options: InstallOptions = {},
): Promise<Updated | Failure> {
  const plan = await planUpdate(ctx, id, options);
  if (plan !== null && "ok" in plan) return plan;
  const app = getInstalled(ctx.db, id);
  if (!app) return fail("not_installed", { app: id });
  if (plan === null) {
    options.onProgress?.({ phase: "done", app: id, version: app.activeVersion });
    return { app, from: app.activeVersion, to: null, removed: [] };
  }
  return applyUpdate(ctx, plan, options);
}

/** Installs a planned update and cleans up; the service plans first, to answer at once, then runs this */
export async function applyUpdate(
  ctx: Context,
  plan: Plan,
  options: InstallOptions = {},
): Promise<Updated | Failure> {
  const from = getInstalled(ctx.db, plan.id)?.activeVersion ?? plan.release.tag;
  const result = await install(ctx, plan, options);
  if ("ok" in result) return result;
  const removed = cleanup(ctx, plan.id);
  return { app: getInstalled(ctx.db, plan.id) ?? result, from, to: plan.release.tag, removed };
}

export type SwitchOptions = InstallOptions & {
  version: string;
  pin?: boolean;
  /** The download planned beforehand (`planSwitch`), so the service can answer a choice before the job */
  plan?: Plan;
};

/** Whether a version is on disk, so switching to it needs no download */
export const onDisk = (app: InstalledApp, version: string) =>
  app.versions.find((item) => sameTag(item.version, version) && existsSync(item.file));

/**
 * Makes a version the active one: from disk when it is still there, else downloaded again. `pin` pins it or
 * takes the pin away; without it a pinned app stays pinned, to the version it switched to.
 */
export async function switchVersion(
  ctx: Context,
  id: string,
  options: SwitchOptions,
): Promise<Updated | Failure> {
  const app = getInstalled(ctx.db, id);
  if (!app) return fail("not_installed", { app: id });
  const local = onDisk(app, options.version);
  // "done" comes once the pin is set too, so a listener that reloads sees the end state
  const inner = {
    ...options,
    onProgress: (progress: Progress) => progress.phase !== "done" && options.onProgress?.(progress),
  };
  const result = local
    ? local.version === app.activeVersion
      ? app
      : await activate(ctx, id, local.version, inner)
    : await download(ctx, app, inner);
  if ("ok" in result) return result;
  const pin = options.pin ?? pinnedVersion(app) !== undefined;
  setPinned(ctx.db, id, pin ? result.activeVersion : null);
  const removed = cleanup(ctx, id);
  const switched = getInstalled(ctx.db, id) ?? result;
  options.onProgress?.({ phase: "done", app: id, version: switched.activeVersion });
  return { app: switched, from: app.activeVersion, to: switched.activeVersion, removed };
}

/** What switching to a version no longer on disk downloads */
export async function planSwitch(ctx: Context, id: string, options: SwitchOptions): Promise<Plan | Failure> {
  const app = getInstalled(ctx.db, id);
  if (!app) return fail("not_installed", { app: id });
  // An app adopted without a repository has only what is on disk
  if (app.repo === "") return fail("version_not_on_disk", { app: app.id, version: options.version });
  const result = await fetchReleases(ctx.github, app.repo);
  if (!result.ok)
    return fail(
      result.code,
      result.code === "rate_limited" && result.reset ? { reset: result.reset } : undefined,
    );
  if (result.value.source === "feed") return fail("rate_limited");
  return planVersion(ctx, app, result.value.releases, options);
}

async function download(
  ctx: Context,
  app: InstalledApp,
  options: SwitchOptions,
): Promise<InstalledApp | Failure> {
  const plan = options.plan ?? (await planSwitch(ctx, app.id, options));
  return "ok" in plan ? plan : install(ctx, plan, options);
}
