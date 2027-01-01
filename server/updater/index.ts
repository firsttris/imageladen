import { existsSync } from "node:fs";
import type { Release } from "../../shared/github.ts";
import {
  buildOf,
  type InstalledApp,
  newerVersion,
  type Progress,
  pendingUpdate,
  pinnedVersion,
  type UpdateStatus,
} from "../../shared/installed.ts";
import { inPool } from "../../shared/pool.ts";
import { buildName, isRolling, releaseTag } from "../../shared/tag.ts";
import {
  follows,
  isNewer,
  isRebuilt,
  newerBuild,
  pickRelease,
  sameTag,
  variantFor,
} from "../assets/index.ts";
import { lookupApp } from "../catalog/index.ts";
import type { Context } from "../context.ts";
import { fetchFeed, fetchReleases, isJumbled, type ReleaseOptions } from "../github/index.ts";
import {
  activate,
  type Failure,
  fail,
  githubFailure,
  type InstallOptions,
  install,
  type Plan,
  planFrom,
  versionPath,
} from "../installer/index.ts";
import { getInstalled, listInstalled, recordCheck, setPinned } from "../registry/index.ts";
import { cleanup } from "./cleanup.ts";

/**
 * Updates, switching version, pinning and cleaning up (PLAN.md, module `updater`). The rule for old versions:
 * the active and the previous version stay on disk, the pinned one always; older ones are downloaded again
 * when needed.
 */

export { cleanup, dropOldVersions, keptVersions } from "./cleanup.ts";
export { isNewer, sameTag, variantFor };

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
    file: versionPath(ctx, app.id, plan.release.tag, { digest: plan.asset.digest }),
  };
}

/** `tag`: the release of a newer build, whose version has a name of its own (`buildName`) */
type Found = { latest: string | null; newer: boolean; releases?: Release[]; tag?: string };

/**
 * The newest version of an app. Without a token the feed comes first and costs no API request; the API is
 * asked only when the feed shows another version than the active one, to get the files.
 */
async function newest(
  ctx: Context,
  app: InstalledApp,
  options: ReleaseOptions = {},
): Promise<Found | Failure> {
  // An app adopted without a repository has nowhere to look
  if (app.repo === "") return { latest: null, newer: false };
  const followed = releaseTag(app.activeVersion);
  // The feed says nothing of the files, and only they tell the builds of a rolling release apart
  const rolling = isRolling(followed);
  const feed = ctx.github.token() || rolling ? [] : ((await fetchFeed(ctx.github, app.repo, options)) ?? []);
  // Nor is the first entry the newest in every feed
  const [top] = isJumbled(feed) ? [] : feed;
  if (top && sameTag(top.tag, app.activeVersion)) return { latest: app.activeVersion, newer: false };
  const result = await fetchReleases(ctx.github, app.repo, { ...options, tag: top?.tag });
  if (!result.ok) return githubFailure(result);
  // GitHub could not be asked: "up to date" would be a guess
  if (result.value.stale) return githubFailure(result.value.stale);
  const { releases, source } = result.value;
  if (source === "feed" && (rolling || isJumbled(releases))) return fail("rate_limited");
  if (rolling && result.value.unconfirmed) return githubFailure(result.value.unconfirmed);
  const pattern = appRefOf(ctx, app)?.entry?.assetPattern;
  const build = rolling ? newerBuild(app, releases, pattern) : undefined;
  if (build) return { latest: build, newer: true, releases, tag: followed };
  if (follows(releases, app.activeVersion)) return { latest: app.activeVersion, newer: false };
  const tags = releases.map((release) => release.tag);
  if (source === "feed") {
    const latest = releases.find((release) => !release.prerelease)?.tag ?? null;
    return { latest, newer: isNewer(tags, latest, app.activeVersion) };
  }
  const chosen = pickRelease(releases, { pattern });
  const latest = chosen && "pick" in chosen ? chosen.release.tag : null;
  return { latest, newer: isNewer(tags, latest, app.activeVersion), releases };
}

/** The active version, for a rolling release with its build */
const activeBuild = (app: InstalledApp) => {
  const active = app.versions.find((version) => version.version === app.activeVersion);
  return active ? buildOf(active) : app.activeVersion;
};

const statusOf = (app: InstalledApp, error?: string): UpdateStatus => ({
  app: app.id,
  current: app.activeVersion,
  latest: newerVersion(app) ?? null,
  available: pendingUpdate(app) !== undefined,
  pinned: pinnedVersion(app) !== undefined,
  ...(error ? { error } : {}),
});

export type CheckOptions = { ids?: string[]; maxAgeMs?: number; now?: number };

/** Enough to be done with a full shelf in a moment, few enough to stay polite to GitHub */
const CHECKS_AT_ONCE = 6;

/**
 * Checks the installed apps (or the ones named) for newer versions and stores what it finds. An app checked
 * within `maxAgeMs` keeps its stored answer, so opening the interface does not cost requests.
 */
export async function checkUpdates(ctx: Context, options: CheckOptions = {}): Promise<UpdateStatus[]> {
  const { ids, maxAgeMs, now = Date.now() } = options;
  const check = async (app: InstalledApp): Promise<UpdateStatus | undefined> => {
    const fresh =
      maxAgeMs !== undefined && app.checkedAt !== null && now - Date.parse(app.checkedAt) < maxAgeMs;
    if (fresh) return statusOf(app);
    // Without an age the user or the timer asks: what GitHub says now counts
    const found = await newest(ctx, app, maxAgeMs === undefined ? { maxAgeMs: 0 } : {});
    if ("ok" in found) return statusOf(app, found.code);
    // An update that ran meanwhile has changed what is installed: its own check stands
    const current = getInstalled(ctx.db, app.id);
    if (current && activeBuild(current) !== activeBuild(app)) return statusOf(current);
    recordCheck(ctx.db, app.id, found.newer ? found.latest : app.activeVersion, now);
    const checked = getInstalled(ctx.db, app.id);
    return checked && statusOf(checked);
  };
  const apps = listInstalled(ctx.db).filter((app) => !ids || ids.includes(app.id));
  return (await inPool(CHECKS_AT_ONCE, apps, check)).filter((status) => status !== undefined);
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
  return planVersion(ctx, app, found.releases, { ...options, version: found.tag ?? found.latest });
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
  const before = getInstalled(ctx.db, plan.id);
  const old = before?.versions.find((version) => version.version === before.activeVersion);
  const result = await install(ctx, plan, options);
  if ("ok" in result) return result;
  const removed = cleanup(ctx, plan.id);
  const { tag } = plan.release;
  const from = old?.version ?? tag;
  const rebuilt = old && plan.asset.digest && isRebuilt(old, tag, plan.asset.digest);
  return {
    app: getInstalled(ctx.db, plan.id) ?? result,
    from: rebuilt && from === tag ? buildName(tag, old.digest) : from,
    to: rebuilt && plan.asset.digest ? buildName(tag, plan.asset.digest) : tag,
    removed,
  };
}

export type SwitchOptions = InstallOptions & {
  version: string;
  pin?: boolean;
  /** The download planned beforehand (`planSwitch`), so the service can answer a choice before the job */
  plan?: Plan;
};

/** Whether a version is on disk, so switching to it needs no download */
export const onDisk = (app: InstalledApp, version: string) =>
  app.versions.find(
    (item) => (sameTag(item.version, version) || buildOf(item) === version) && existsSync(item.file),
  );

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

/** The tag a build named by its digest (`continuous+3f2a91c0`) has while it is the published one */
const publishedTag = (releases: Release[], version: string): string => {
  const tag = releaseTag(version);
  const assets = releases.find((release) => release.tag === tag)?.assets ?? [];
  return assets.some(({ digest }) => digest && buildName(tag, digest) === version) ? tag : version;
};

/** What switching to a version no longer on disk downloads */
export async function planSwitch(ctx: Context, id: string, options: SwitchOptions): Promise<Plan | Failure> {
  const app = getInstalled(ctx.db, id);
  if (!app) return fail("not_installed", { app: id });
  // An app adopted without a repository has only what is on disk
  if (app.repo === "") return fail("version_not_on_disk", { app: app.id, version: options.version });
  const result = await fetchReleases(ctx.github, app.repo);
  if (!result.ok) return githubFailure(result);
  if (result.value.source === "feed") return fail("rate_limited");
  const { releases, unconfirmed } = result.value;
  const plan = planVersion(ctx, app, releases, {
    ...options,
    version: publishedTag(releases, options.version),
  });
  if (!("ok" in plan) && unconfirmed && isRolling(plan.release.tag)) return githubFailure(unconfirmed);
  return plan;
}

async function download(
  ctx: Context,
  app: InstalledApp,
  options: SwitchOptions,
): Promise<InstalledApp | Failure> {
  const plan = options.plan ?? (await planSwitch(ctx, app.id, options));
  return "ok" in plan ? plan : install(ctx, plan, options);
}
