import { githubError } from "../../server/api/routes/github-error.ts";
import { pickRelease } from "../../server/assets/index.ts";
import { fetchReleases } from "../../server/github/releases.ts";
import type { Asset } from "../../shared/github.ts";
import type { InstalledApp, UpdateStatus } from "../../shared/installed.ts";
import type { DemoDeps } from "./deps.ts";

/**
 * Which release and file an install, update or switch takes, chosen by the service's own rules
 * (server/assets). The demo assumes an x86_64 computer, the most common one.
 */

export const ARCH = "x86_64";

export type Chosen =
  { ok: true; tag: string; asset: Asset } | { ok: false; status: 400 | 404 | 409 | 429 | 502; body: object };

export async function choose(
  deps: DemoDeps,
  repo: string,
  pattern: string | undefined,
  version?: string,
  asset?: string,
): Promise<Chosen> {
  const releases = await fetchReleases(deps.github, repo);
  if (!releases.ok) {
    const { body, status } = githubError(releases);
    return { ok: false, status, body };
  }
  const chosen = pickRelease(releases.value.releases, { arch: ARCH, pattern, name: asset, version });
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

/** The newest release of an app, recorded as the service's update check does */
export async function check(
  deps: DemoDeps,
  app: InstalledApp,
  now: string,
): Promise<{ app: InstalledApp; status: UpdateStatus }> {
  const pinned = app.versions.some((version) => version.pinned);
  const releases = await fetchReleases(deps.github, app.repo);
  const pick = releases.ok ? pickRelease(releases.value.releases, { arch: ARCH }) : undefined;
  const latest = pick && "release" in pick ? pick.release.tag : null;
  const checked = releases.ok ? { ...app, latestVersion: latest, checkedAt: now } : app;
  return {
    app: checked,
    status: {
      app: app.id,
      current: app.activeVersion,
      latest,
      available: latest !== null && latest !== app.activeVersion,
      pinned,
      ...(releases.ok ? {} : { error: releases.code }),
    },
  };
}
