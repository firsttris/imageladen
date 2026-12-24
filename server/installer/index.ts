import { chmodSync, existsSync, mkdirSync, readdirSync, rmdirSync, rmSync } from "node:fs";
import { dirname, join } from "node:path";
import type { Category } from "../../shared/catalog.ts";
import type { Candidate } from "../../shared/errors.ts";
import type { Release } from "../../shared/github.ts";
import { type InstalledApp, type Progress, pinnedVersion } from "../../shared/installed.ts";
import { SELF } from "../../shared/self.ts";
import { displayVersion } from "../../shared/tag.ts";
import {
  type Arch,
  latestFor,
  type PickOptions,
  pickAsset,
  pickRelease,
  variantOf,
} from "../assets/index.ts";
import { type AppRef, getEntry, lookupApp } from "../catalog/index.ts";
import type { Context } from "../context.ts";
import { fetchReleases } from "../github/index.ts";
import {
  attachRepo,
  getInstalled,
  recordActivation,
  recordInstall,
  removeRecord,
  setAssetChoice,
  setPinned,
} from "../registry/index.ts";
import { readSettings } from "../settings/index.ts";
import { followSelf, unlinkSelf } from "../timer/link.ts";
import { deltaPartOf } from "./delta/index.ts";
import { extract } from "./extract.ts";
import { fetchFile } from "./fetch-file.ts";
import { appFolder, makeFolder } from "./folder.ts";
import { integrate, refreshMenus } from "./integrate.ts";
import { acquireLock } from "./lock.ts";
import { chooseName, embeddedName } from "./name.ts";
import { type Recognised, recogniseLocal } from "./recognise.ts";

/**
 * Installing and removing apps (PLAN.md, module `installer`), shared by the service and the command line.
 * Everything a caller can get wrong or the network can break comes back as an error code with parameters.
 */

export type Failure = {
  ok: false;
  code: string;
  params?: Record<string, string | number>;
  /** The files to choose from, for `ambiguous_asset` */
  candidates?: Candidate[];
};

export type { Candidate };

export type Plan = {
  id: string;
  name: string;
  repo: string;
  source: "catalog" | "github";
  category: Category;
  release: Release;
  asset: { name: string; size: number | null; url: string; digest: string | null };
  file: string;
  /** What an update check of the same releases stores once this release is active (`latestFor`) */
  latest: string;
  /** An app adopted without a repository whose file is a release of this one: it is updated instead */
  recognised?: Recognised;
  /** The file chosen among several (`asset`), remembered for later updates as its variant (`variantOf`) */
  choice?: string;
};

export type InstallOptions = {
  version?: string;
  asset?: string;
  /** A regular expression on the file name, in place of the catalog's `assetPattern` */
  pattern?: string;
  /** The variant that settles a release with several files (`PickOptions.variant`) */
  variant?: string;
  arch?: Arch;
  onProgress?: (progress: Progress) => void;
  signal?: AbortSignal;
};

export const fail = (code: string, params?: Failure["params"], candidates?: Candidate[]): Failure => ({
  ok: false,
  code,
  ...(params ? { params } : {}),
  ...(candidates ? { candidates } : {}),
});

/** `owner/repo`, a GitHub link or a catalog id, as one reference */
export function parseAppRef(text: string): string {
  const link =
    /^(?:https?:\/\/)?(?:www\.)?github\.com\/([A-Za-z0-9_.-]+)\/([A-Za-z0-9_.-]+?)(?:\.git)?(?:[/?#].*)?$/.exec(
      text.trim(),
    );
  return link ? `${link[1]}/${link[2]}` : text.trim();
}

/** A file name for a version: the tag with anything but letters, digits and `._+@-` replaced */
export const versionFile = (version: string) => `${version.replace(/[^A-Za-z0-9._+@-]/g, "_")}.AppImage`;

/**
 * Where a version of an app goes: named by the version its tag shows (`windows-v3.3.0` → `v3.3.0.AppImage`), or by
 * the whole tag when another version of the app already holds that file (`linux-v3.3.0` next to `windows-v3.3.0`),
 * else by the whole tag and a number (`v3.3.0_2` when `linux-v3.3.0` took `v3.3.0.AppImage` first)
 */
export function versionPath(ctx: Context, id: string, tag: string): string {
  const folder = appFolder(ctx, id);
  const others = (getInstalled(ctx.db, id)?.versions ?? []).filter((item) => item.version !== tag);
  const free = (name: string) => !others.some((item) => item.file === join(folder, name));
  const whole = versionFile(tag);
  // One more name than there are other versions: one of them is free
  const numbered = others.map((_, index) => whole.replace(/\.AppImage$/, `_${index + 2}.AppImage`));
  const name = [versionFile(displayVersion(tag)), whole, ...numbered].find(free);
  return join(folder, name ?? whole);
}

/**
 * The id of a repository outside the catalog: its name, or `owner-name` when the name is a catalog id or an
 * installed app's id that belongs to another repository
 */
export function repoId(ctx: Context, repo: string): string {
  const [owner = "", name = repo] = repo.toLowerCase().split("/");
  const taken = [getEntry(ctx.db, name)?.repo, getInstalled(ctx.db, name)?.repo].some(
    (other) => other !== undefined && other.toLowerCase() !== repo.toLowerCase(),
  );
  return taken ? `${owner}-${name}` : name;
}

/** What would be installed: the app, the release and the file, without touching anything */
export async function planInstall(
  ctx: Context,
  ref: string,
  options: InstallOptions = {},
): Promise<Plan | Failure> {
  const app = lookupApp(ctx.db, parseAppRef(ref));
  if (!app) return fail("not_found", { app: ref });
  const releases = await fetchReleases(ctx.github, app.repo);
  if (!releases.ok)
    return fail(
      releases.code,
      releases.code === "rate_limited" && releases.reset ? { reset: releases.reset } : undefined,
    );
  // The feed lists no files; installing needs the API
  if (releases.value.source === "feed") return fail("rate_limited");
  const plan = planFrom(ctx, app, releases.value.releases, options);
  if ("ok" in plan) return plan;
  const recognised = await recogniseLocal(ctx, app, releases.value.releases);
  if (!recognised) return plan;
  // The app's files stay in the folder the local app has
  const file = join(appFolder(ctx, recognised.app), versionFile(plan.release.tag));
  const { id, name, source } = recognised;
  return { ...plan, id, name, source, file, recognised };
}

/** The plan for releases already fetched: the release, the file for this machine and where it goes */
export function planFrom(
  ctx: Context,
  app: AppRef,
  releases: Release[],
  options: InstallOptions = {},
): Plan | Failure {
  const pickOptions = {
    arch: options.arch,
    pattern: options.pattern ?? app.entry?.assetPattern,
    variant: options.variant,
  };
  const chosen = pickRelease(releases, { ...pickOptions, version: options.version, name: options.asset });
  if (!chosen) return fail("no_release", { repo: app.repo });
  if (!("pick" in chosen)) return fail("version_not_found", { version: chosen.version });
  const { pick, release } = chosen;
  if (!pick.ok && pick.code === "ambiguous_asset")
    return fail(
      "ambiguous_asset",
      { version: release.tag },
      pick.candidates.map(({ name, size }) => ({ name, size })),
    );
  if (!pick.ok) return fail("no_matching_asset", { version: release.tag, arch: pick.arch ?? process.arch });
  const id = app.entry?.id ?? repoId(ctx, app.repo);
  return {
    id,
    name: app.entry?.name ?? app.repo.split("/")[1] ?? app.repo,
    repo: app.repo,
    source: app.entry ? "catalog" : "github",
    category: app.entry?.category ?? "other",
    release,
    asset: pick.asset,
    file: versionPath(ctx, id, release.tag),
    latest: latestFor(releases, release.tag, app.entry?.assetPattern),
    ...choiceOf(release, pick.asset.name, options.asset !== undefined ? pickOptions : undefined),
  };
}

/** A file named among several is remembered; a name the release would have picked anyway is not a choice */
function choiceOf(release: Release, name: string, options?: PickOptions) {
  if (!options) return {};
  const pick = pickAsset(release, { ...options, variant: undefined });
  return !pick.ok && pick.code === "ambiguous_asset" ? { choice: variantOf(name, release.tag) } : {};
}

export type SetUp = { id: string; name: string; category: Category; version: string; file: string };

/**
 * Extracts the entry and icon of a file on disk and writes them, replacing the app's previous icons; also answers
 * the name the AppImage's own entry gives
 */
export async function setUp(ctx: Context, target: SetUp, onProgress: (progress: Progress) => void) {
  onProgress({ phase: "setup", app: target.id, step: "extract" });
  chmodSync(target.file, 0o755);
  const workDir = join(ctx.paths.data, "tmp");
  mkdirSync(workDir, { recursive: true });
  const extracted = await extract(target.file, workDir);
  onProgress({ phase: "setup", app: target.id, step: "integrate" });
  const integration = integrate(
    { paths: ctx.paths, ...target, extracted },
    getInstalled(ctx.db, target.id)?.iconFiles,
  );
  return { integration, entryName: embeddedName(extracted.desktop) };
}

/**
 * Makes a version that is still on disk the active one: no download, the start menu entry points to it. An
 * update never replaces a running file, so switching back is as quick as this.
 */
export async function activate(
  ctx: Context,
  id: string,
  version: string,
  options: InstallOptions = {},
): Promise<InstalledApp | Failure> {
  const { onProgress = () => {} } = options;
  const app = getInstalled(ctx.db, id);
  if (!app) return fail("not_installed", { app: id });
  const onDisk = app.versions.find((item) => item.version === version);
  if (!onDisk || !existsSync(onDisk.file)) return fail("version_not_on_disk", { app: id, version });
  const lock = acquireLock(join(ctx.paths.data, "locks"), id);
  if (!lock) return fail("busy", { app: id });
  try {
    const category = getEntry(ctx.db, id)?.category ?? "other";
    const target = { id, name: app.name, category, version, file: onDisk.file };
    const { integration } = await setUp(ctx, target, onProgress);
    const result = recordActivation(ctx.db, id, version, integration);
    followSelf(ctx, result);
    onProgress({ phase: "done", app: id, version });
    return result;
  } finally {
    lock.release();
  }
}

/**
 * Downloads, checks, extracts and integrates; the lock keeps a second install of the same app out. A version
 * that is already on disk is only made the active one again. Installing another version of a pinned app is a
 * switch, so the pin moves to it, as `laden version` without --pin/--unpin does (PLAN.md, "Settled in step 4").
 */
export async function install(
  ctx: Context,
  plan: Plan,
  options: InstallOptions = {},
): Promise<InstalledApp | Failure> {
  if (plan.recognised) {
    const attached = await attach(ctx, plan.recognised, options.onProgress);
    if ("ok" in attached) return attached;
  }
  const before = getInstalled(ctx.db, plan.id);
  const installed = await installPlan(ctx, plan, options);
  const result =
    "ok" in installed || plan.choice === undefined ? installed : setAssetChoice(ctx.db, plan.id, plan.choice);
  if ("ok" in result || !before || pinnedVersion(before) === undefined) return result;
  return pinnedVersion(result) === plan.release.tag ? result : setPinned(ctx.db, plan.id, plan.release.tag);
}

/**
 * Takes a local app under the repository its file was recognised in (PLAN.md, "Recognising an AppImage by its
 * digest"). When it becomes a catalog app its id changes, so its entry and icon are written again under the new
 * one; the install that follows then updates it like any app.
 */
async function attach(
  ctx: Context,
  recognised: Recognised,
  onProgress: (progress: Progress) => void = () => {},
): Promise<InstalledApp | Failure> {
  const ids = [...new Set([recognised.app, recognised.id])];
  const locks = ids.map((id) => acquireLock(join(ctx.paths.data, "locks"), id));
  try {
    const busy = ids.find((_, index) => !locks[index]);
    if (busy) return fail("busy", { app: busy });
    const app = getInstalled(ctx.db, recognised.app);
    if (app?.repo !== "" || !app.versions.some((item) => item.version === recognised.version))
      return fail("not_installed", { app: recognised.app });
    const attached = attachRepo(ctx.db, { ...recognised, from: recognised.app });
    const active = attached.versions.find((item) => item.version === attached.activeVersion);
    if (recognised.app === recognised.id || !active) return attached;
    for (const file of [app.desktopFile, ...app.iconFiles]) rmSync(file, { force: true });
    const category = getEntry(ctx.db, attached.id)?.category ?? "other";
    const target = { id: attached.id, name: attached.name, category };
    const { integration } = await setUp(
      ctx,
      { ...target, version: active.version, file: active.file },
      onProgress,
    );
    return recordActivation(ctx.db, attached.id, active.version, integration);
  } finally {
    for (const lock of locks) lock?.release();
  }
}

async function installPlan(
  ctx: Context,
  plan: Plan,
  options: InstallOptions,
): Promise<InstalledApp | Failure> {
  const { onProgress = () => {}, signal } = options;
  const installed = getInstalled(ctx.db, plan.id);
  const same = installed?.versions.find((version) => version.version === plan.release.tag);
  if (installed && same && existsSync(same.file)) {
    if (installed.activeVersion !== plan.release.tag)
      return activate(ctx, plan.id, plan.release.tag, options);
    onProgress({ phase: "done", app: plan.id, version: plan.release.tag });
    return installed;
  }
  const lock = acquireLock(join(ctx.paths.data, "locks"), plan.id);
  if (!lock) return fail("busy", { app: plan.id });
  try {
    if (!makeFolder(dirname(plan.file))) return fail("folder_unavailable", { folder: dirname(plan.file) });
    const report = (received: number, total: number | null) =>
      onProgress({ phase: "download", app: plan.id, received, total: total ?? plan.asset.size });
    const result = await fetchFile(plan, installed, {
      fetcher: ctx.github.fetcher,
      signal,
      onProgress: report,
    });
    if (!result.ok) {
      if (signal?.aborted) return fail("cancelled", { app: plan.id });
      const { ok: _ok, code, ...params } = result;
      return fail(code, params as Failure["params"]);
    }
    const { id, name, category, file } = plan;
    const { integration, entryName } = await setUp(
      ctx,
      { id, name, category, file, version: plan.release.tag },
      onProgress,
    );
    const app = recordInstall(ctx.db, {
      id: plan.id,
      name: chooseName(installed?.name, entryName, plan.name),
      repo: plan.repo,
      source: plan.source,
      mode: readSettings(ctx.db, ctx.paths.home).defaultMode,
      latest: plan.latest,
      ...integration,
      version: {
        version: plan.release.tag,
        file: plan.file,
        asset: plan.asset.name,
        size: result.size,
        digest: result.digest,
      },
    });
    followSelf(ctx, app);
    onProgress({ phase: "done", app: plan.id, version: plan.release.tag });
    return app;
  } finally {
    lock.release();
  }
}

/** The files a removal deletes: every version, the entry and the icons */
export const filesOf = (app: InstalledApp) => [
  ...app.versions.map((version) => version.file),
  app.desktopFile,
  ...app.iconFiles,
];

/** Removes an app: its files, its entry, its icons and its record. The app's folder goes when it is empty */
export function remove(ctx: Context, id: string): InstalledApp | Failure {
  const app = getInstalled(ctx.db, id);
  if (!app) return fail("not_installed", { app: id });
  const lock = acquireLock(join(ctx.paths.data, "locks"), id);
  if (!lock) return fail("busy", { app: id });
  try {
    const folders = new Set(app.versions.map((version) => dirname(version.file)));
    for (const file of filesOf(app)) rmSync(file, { force: true });
    for (const version of app.versions)
      for (const leftover of [`${version.file}.part`, `${version.file}.part.from`])
        rmSync(leftover, { force: true });
    for (const folder of folders) rmSync(deltaPartOf(folder, id), { force: true });
    for (const folder of folders)
      if (existsSync(folder) && readdirSync(folder).length === 0) rmdirSync(folder);
    removeRecord(ctx.db, id);
    if (id === SELF.id) unlinkSelf(ctx);
    refreshMenus(ctx.paths);
    return app;
  } finally {
    lock.release();
  }
}
