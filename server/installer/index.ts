import { existsSync, readdirSync, rmSync, statSync } from "node:fs";
import { dirname, join } from "node:path";
import type { Category } from "../../shared/catalog.ts";
import type { Candidate } from "../../shared/errors.ts";
import type { Release } from "../../shared/github.ts";
import { type InstalledApp, type Progress, pinnedVersion } from "../../shared/installed.ts";
import { buildName, displayVersion, isRolling } from "../../shared/tag.ts";
import { isCutOff } from "../appimage/squashfs.ts";
import {
  type Arch,
  isRebuilt,
  latestFor,
  type PickOptions,
  pickAsset,
  pickRelease,
  variantOf,
} from "../assets/index.ts";
import { type AppRef, getEntry, lookupApp } from "../catalog/index.ts";
import type { Context } from "../context.ts";
import { isDiskFull } from "../files.ts";
import { fetchReleases, type GithubFailure } from "../github/index.ts";
import { canonical } from "../paths.ts";
import {
  getInstalled,
  recordActivation,
  recordInstall,
  setAssetChoice,
  setPinned,
} from "../registry/index.ts";
import { readSettings } from "../settings/index.ts";
import { followSelf } from "../timer/link.ts";
import { attach } from "./attach.ts";
import { fetchFile } from "./fetch-file.ts";
import { appFolder, makeFolder } from "./folder.ts";
import { acquireLock } from "./lock.ts";
import { chooseName } from "./name.ts";
import { dropParts } from "./parts.ts";
import { type Recognised, recogniseLocal } from "./recognise.ts";
import { setUp } from "./set-up.ts";
import { sha256 } from "./sha256.ts";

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

export { filesOf, remove } from "./remove.ts";
export { setUp } from "./set-up.ts";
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

export const githubFailure = (failure: GithubFailure): Failure =>
  fail(failure.code, failure.code === "rate_limited" && failure.reset ? { reset: failure.reset } : undefined);

/** For a `catch`: a full disk is the user's to solve and gets its code, anything else is thrown on */
export function diskFull(error: unknown): Failure {
  if (isDiskFull(error)) return fail("disk_full");
  throw error;
}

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
 * else by the whole tag and a number (`v3.3.0_2` when `linux-v3.3.0` took `v3.3.0.AppImage` first). `own` is a file
 * about to go there, which may lie in its place already; `digest` that of the file to come, as a new build of a
 * rolling release does not replace the one that may be running
 */
export function versionPath(
  ctx: Context,
  id: string,
  tag: string,
  { own, digest = null }: { own?: string; digest?: string | null } = {},
): string {
  const folder = appFolder(ctx, id);
  const versions = getInstalled(ctx.db, id)?.versions ?? [];
  const holder = (file: string) => versions.find((item) => item.file === file);
  const free = (name: string) => {
    const file = join(folder, name);
    if (own !== undefined && canonical(own) === canonical(file)) return true;
    // A file nobody recorded was put there by the user; it is not ours to replace
    const held = holder(file);
    return held ? held.version === tag && !isRebuilt(held, tag, digest) : !existsSync(file);
  };
  const whole = versionFile(tag);
  const numbered = Array.from({ length: versions.length + 100 }, (_, index) =>
    whole.replace(/\.AppImage$/, `_${index + 2}.AppImage`),
  );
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
  if (!releases.ok) return githubFailure(releases);
  // The feed lists no files; installing needs the API
  if (releases.value.source === "feed") return fail("rate_limited");
  const plan = planFrom(ctx, app, releases.value.releases, options);
  if ("ok" in plan) return plan;
  const { unconfirmed } = releases.value;
  // The last known digest of a file that may have been replaced since
  if (unconfirmed && isRolling(plan.release.tag)) return githubFailure(unconfirmed);
  const recognised = await recogniseLocal(ctx, app, releases.value.releases);
  if (!recognised) return plan;
  // The app's files stay in the folder the local app has
  const file = versionPath(ctx, recognised.app, plan.release.tag, { digest: plan.asset.digest });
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
    file: versionPath(ctx, id, release.tag, { digest: pick.asset.digest }),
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
    const result = await setUp(ctx, target, onProgress, ({ integration }) =>
      recordActivation(ctx.db, id, version, integration),
    );
    followSelf(ctx, result);
    onProgress({ phase: "done", app: id, version });
    return result;
  } catch (error) {
    return diskFull(error);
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

async function installPlan(
  ctx: Context,
  plan: Plan,
  options: InstallOptions,
): Promise<InstalledApp | Failure> {
  const { onProgress = () => {} } = options;
  const installed = getInstalled(ctx.db, plan.id);
  const same = installed?.versions.find((version) => version.version === plan.release.tag);
  const current = same && !isRebuilt(same, plan.release.tag, plan.asset.digest);
  if (installed && current && existsSync(same.file)) {
    if (installed.activeVersion !== plan.release.tag)
      return activate(ctx, plan.id, plan.release.tag, options);
    onProgress({ phase: "done", app: plan.id, version: plan.release.tag });
    return installed;
  }
  const lock = acquireLock(join(ctx.paths.data, "locks"), plan.id);
  if (!lock) return fail("busy", { app: plan.id });
  try {
    return await downloadAndSetUp(ctx, plan, options);
  } catch (error) {
    return diskFull(error);
  } finally {
    lock.release();
  }
}

/**
 * The file of an install that was killed before its record: whole, and nothing knows of it. It may have a number, as
 * the builds of a rolling release do
 */
async function leftBehind(ctx: Context, { id, release, asset, file }: Plan): Promise<string | undefined> {
  const { digest, size } = asset;
  const folder = dirname(file);
  if (!digest || !existsSync(folder)) return undefined;
  const stem = versionFile(displayVersion(release.tag)).replace(/\.AppImage$/, "");
  const recorded = getInstalled(ctx.db, id)?.versions.map((version) => version.file) ?? [];
  const isLeft = (name: string) =>
    name.startsWith(stem) && /^(_\d+)?\.AppImage$/.test(name.slice(stem.length));
  const left = readdirSync(folder)
    .filter(isLeft)
    .map((name) => join(folder, name))
    .filter((path) => path !== file && !recorded.includes(path) && statSync(path).size === size);
  for (const path of left) if ((await sha256(path)) === digest.toLowerCase()) return path;
  return undefined;
}

async function downloadAndSetUp(ctx: Context, plan: Plan, options: InstallOptions) {
  const { onProgress = () => {}, signal } = options;
  const installed = getInstalled(ctx.db, plan.id);
  const folder = dirname(plan.file);
  if (!makeFolder(folder)) return fail("folder_unavailable", { folder });
  const report = (received: number, total: number | null) =>
    onProgress({ phase: "download", app: plan.id, received, total: total ?? plan.asset.size });
  const left = await leftBehind(ctx, plan);
  const file = left ?? plan.file;
  const result = left
    ? { ok: true as const, size: statSync(left).size, digest: plan.asset.digest?.toLowerCase() ?? "" }
    : await fetchFile(plan, installed, {
        fetcher: ctx.github.fetcher,
        signal,
        onProgress: report,
      });
  if (!result.ok) {
    if (signal?.aborted) return fail("cancelled", { app: plan.id });
    const { ok: _ok, code, ...params } = result;
    return fail(code, params as Failure["params"]);
  }
  // Without a checksum nothing else tells that the uploaded file itself was cut off
  if (!plan.asset.digest && isCutOff(file)) {
    rmSync(file, { force: true });
    return fail("incomplete_file", { app: plan.id });
  }
  const { id, name, category } = plan;
  const version = plan.release.tag;
  const replaced = installed?.versions.find((item) => item.version === version && item.file !== file);
  try {
    const app = await setUp(ctx, { id, name, category, file, version }, onProgress, (done) =>
      recordInstall(ctx.db, {
        id,
        name: chooseName(installed?.name, done.entryName, plan.name),
        repo: plan.repo,
        source: plan.source,
        mode: readSettings(ctx.db, ctx.paths.home).defaultMode,
        latest: plan.latest,
        keepAs: replaced && existsSync(replaced.file) ? buildName(version, replaced.digest) : undefined,
        ...done.integration,
        version: { version, file, asset: plan.asset.name, size: result.size, digest: result.digest },
      }),
    );
    followSelf(ctx, app);
    // Of versions that were never finished: this one is newer, or wanted instead
    dropParts(folder);
    onProgress({ phase: "done", app: id, version });
    return app;
  } catch (error) {
    if (!left && !getInstalled(ctx.db, id)?.versions.some((item) => item.file === file))
      rmSync(file, { force: true });
    throw error;
  }
}
