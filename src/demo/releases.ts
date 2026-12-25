import { githubError } from "../../server/api/routes/github-error.ts";
import { isNewer, pickRelease, variantFor } from "../../server/assets/index.ts";
import { fetchReleases } from "../../server/github/releases.ts";
import type { Asset } from "../../shared/github.ts";
import {
  type InstalledApp,
  newerVersion,
  pendingUpdate,
  pinnedVersion,
  type UpdateStatus,
} from "../../shared/installed.ts";
import type { DemoDeps } from "./deps.ts";

/**
 * Which release and file an install, update or switch takes, chosen by the service's own rules
 * (server/assets). The demo assumes an x86_64 computer, the most common one.
 */

export const ARCH = "x86_64";

export type Chosen =
  { ok: true; tag: string; asset: Asset } | { ok: false; status: 400 | 404 | 409 | 429 | 502; body: object };

/** What settles the file: the catalog's pattern, a version, the file named, the variant installed before */
export type ChooseOptions = { pattern?: string; version?: string; asset?: string; variant?: string };

export async function choose(deps: DemoDeps, repo: string, options: ChooseOptions = {}): Promise<Chosen> {
  const releases = await fetchReleases(deps.github, repo);
  if (!releases.ok) {
    const { body, status } = githubError(releases);
    return { ok: false, status, body };
  }
  const { pattern, version, asset, variant } = options;
  const chosen = pickRelease(releases.value.releases, { arch: ARCH, pattern, name: asset, version, variant });
  if (!chosen) return { ok: false, status: 404, body: { code: "no_release" } };
  if (!("pick" in chosen))
    return {
      ok: false,
      status: 404,
      body: { code: "version_not_found", params: { version: chosen.version } },
    };
  const { pick, release } = chosen;
  if (!pick.ok && pick.code === "ambiguous_asset")
    return {
      ok: false,
      status: 409,
      body: {
        code: "ambiguous_asset",
        params: { version: release.tag },
        candidates: pick.candidates.map(({ name, size }) => ({ name, size })),
      },
    };
  if (!pick.ok)
    return {
      ok: false,
      status: 404,
      body: { code: "no_matching_asset", params: { version: release.tag, arch: ARCH } },
    };
  return { ok: true, tag: release.tag, asset: pick.asset };
}

export const versionFrom = (chosen: { tag: string; asset: Asset }) => ({
  tag: chosen.tag,
  asset: chosen.asset.name,
  size: chosen.asset.size ?? 0,
  digest: chosen.asset.digest ?? null,
});

/** The catalog's pattern for an installed app's files, as the service looks it up (server/updater) */
async function patternOf(deps: DemoDeps, app: InstalledApp): Promise<string | undefined> {
  const catalog = await deps.catalog().catch(() => undefined);
  return catalog?.entries.find((entry) => entry.id === app.id)?.assetPattern;
}

/** How a later version of an installed app is chosen: the catalog's pattern and the variant installed before */
export const optionsFor = async (deps: DemoDeps, app: InstalledApp): Promise<ChooseOptions> => ({
  pattern: await patternOf(deps, app),
  variant: variantFor(app),
});

/**
 * The newest release of an app, recorded as the service's update check does (server/updater): newer only by the
 * order of the releases, so an active prerelease is not "updated" to an older stable release
 */
export async function check(
  deps: DemoDeps,
  app: InstalledApp,
  now: string,
): Promise<{ app: InstalledApp; status: UpdateStatus }> {
  const releases = await fetchReleases(deps.github, app.repo, { maxAgeMs: 0 });
  const failed = releases.ok ? releases.value.stale : releases;
  if (!releases.ok || failed) return { app, status: { ...statusOf(app), error: failed?.code } };
  const pick = pickRelease(releases.value.releases, { arch: ARCH, pattern: await patternOf(deps, app) });
  const latest = pick && "release" in pick ? pick.release.tag : null;
  const tags = releases.value.releases.map((release) => release.tag);
  const newer = isNewer(tags, latest, app.activeVersion);
  const checked = { ...app, latestVersion: newer ? latest : app.activeVersion, checkedAt: now };
  return { app: checked, status: statusOf(checked) };
}

/** The status of an app as the service reports it (server/updater, `statusOf`) */
const statusOf = (app: InstalledApp): UpdateStatus => ({
  app: app.id,
  current: app.activeVersion,
  latest: newerVersion(app) ?? null,
  available: pendingUpdate(app) !== undefined,
  pinned: pinnedVersion(app) !== undefined,
});
