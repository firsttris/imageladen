import { chmodSync, existsSync, mkdirSync, readdirSync, rmdirSync, rmSync } from "node:fs";
import { join } from "node:path";
import type { Category } from "../../shared/catalog.ts";
import type { Release } from "../../shared/github.ts";
import type { InstalledApp, Progress } from "../../shared/installed.ts";
import { type Arch, pickRelease } from "../assets/index.ts";
import { getEntry, lookupApp } from "../catalog/index.ts";
import type { Context } from "../context.ts";
import { fetchReleases } from "../github/index.ts";
import { getInstalled, recordInstall, removeRecord } from "../registry/index.ts";
import { download } from "./download.ts";
import { extract } from "./extract.ts";
import { integrate, refreshMenus } from "./integrate.ts";
import { acquireLock } from "./lock.ts";

/**
 * Installing and removing apps (PLAN.md, module `installer`), shared by the service and the command line.
 * Everything a caller can get wrong or the network can break comes back as an error code with parameters.
 */

export type Failure = {
  ok: false;
  code: string;
  params?: Record<string, string | number>;
  candidates?: string[];
};

export type Plan = {
  id: string;
  name: string;
  repo: string;
  source: "catalog" | "github";
  category: Category;
  release: Release;
  asset: { name: string; size: number | null; url: string; digest: string | null };
  file: string;
};

export type InstallOptions = {
  version?: string;
  asset?: string;
  arch?: Arch;
  onProgress?: (progress: Progress) => void;
  signal?: AbortSignal;
};

const fail = (code: string, params?: Failure["params"], candidates?: string[]): Failure => ({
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
  const chosen = pickRelease(releases.value.releases, {
    version: options.version,
    name: options.asset,
    arch: options.arch,
    pattern: app.entry?.assetPattern,
  });
  if (!chosen) return fail("no_release", { repo: app.repo });
  if (!("pick" in chosen)) return fail("version_not_found", { version: chosen.version });
  const { pick, release } = chosen;
  if (!pick.ok && pick.code === "ambiguous_asset")
    return fail(
      "ambiguous_asset",
      { version: release.tag },
      pick.candidates.map((asset) => asset.name),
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
    file: join(ctx.paths.applications, id, versionFile(release.tag)),
  };
}

/** Downloads, checks, extracts and integrates; the lock keeps a second install of the same app out */
export async function install(
  ctx: Context,
  plan: Plan,
  options: InstallOptions = {},
): Promise<InstalledApp | Failure> {
  const { onProgress = () => {}, signal } = options;
  const installed = getInstalled(ctx.db, plan.id);
  const same = installed?.versions.find((version) => version.version === plan.release.tag);
  // The same version again changes nothing; use `remove` first to set it up anew
  if (installed && same && existsSync(same.file)) {
    onProgress({ phase: "done", app: plan.id, version: plan.release.tag });
    return installed;
  }
  const lock = acquireLock(join(ctx.paths.data, "locks"), plan.id);
  if (!lock) return fail("busy", { app: plan.id });
  try {
    mkdirSync(join(ctx.paths.applications, plan.id), { recursive: true });
    const result = await download({
      url: plan.asset.url,
      file: plan.file,
      digest: plan.asset.digest,
      fetcher: ctx.github.fetcher,
      signal,
      onProgress: (received, total) =>
        onProgress({ phase: "download", app: plan.id, received, total: total ?? plan.asset.size }),
    });
    if (!result.ok) {
      if (signal?.aborted) return fail("cancelled", { app: plan.id });
      const { ok: _ok, code, ...params } = result;
      return fail(code, params as Failure["params"]);
    }
    onProgress({ phase: "setup", app: plan.id, step: "extract" });
    chmodSync(plan.file, 0o755);
    const workDir = join(ctx.paths.data, "tmp");
    mkdirSync(workDir, { recursive: true });
    const extracted = await extract(plan.file, workDir);
    onProgress({ phase: "setup", app: plan.id, step: "integrate" });
    const previous = getInstalled(ctx.db, plan.id);
    const integration = integrate(
      {
        paths: ctx.paths,
        id: plan.id,
        name: plan.name,
        category: plan.category,
        version: plan.release.tag,
        file: plan.file,
        extracted,
      },
      previous?.iconFiles,
    );
    const app = recordInstall(ctx.db, {
      id: plan.id,
      name: plan.name,
      repo: plan.repo,
      source: plan.source,
      ...integration,
      version: {
        version: plan.release.tag,
        file: plan.file,
        asset: plan.asset.name,
        size: result.size,
        digest: result.digest,
      },
    });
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
    for (const file of filesOf(app)) rmSync(file, { force: true });
    for (const version of app.versions) rmSync(`${version.file}.part`, { force: true });
    const folder = join(ctx.paths.applications, id);
    if (existsSync(folder) && readdirSync(folder).length === 0) rmdirSync(folder);
    removeRecord(ctx.db, id);
    refreshMenus(ctx.paths);
    return app;
  } finally {
    lock.release();
  }
}
