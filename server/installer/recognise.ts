import type { Asset, Release } from "../../shared/github.ts";
import type { InstalledApp } from "../../shared/installed.ts";
import type { AppRef } from "../catalog/index.ts";
import type { Context } from "../context.ts";
import { fetchReleasePage, fetchReleases, type GithubContext, PER_PAGE } from "../github/index.ts";
import { getInstalled, listInstalled } from "../registry/index.ts";

/**
 * Recognising an AppImage by its SHA-256 (PLAN.md, "Recognising an AppImage by its digest"): GitHub publishes a
 * digest for each release file (`assets[].digest`, `sha256:<hex>`), and an adopted file carries its own. Names
 * change between releases (`gow3-x86_64.AppImage` became `spartanport-x86_64.AppImage`), digests do not lie.
 */

/** Pages of "List releases" a search reads at most, the one the install flow fetched included */
export const MAX_PAGES = 3;

/** An app adopted without a repository whose file is a release of the repository being installed */
export type Recognised = {
  /** The id and name the local app has */
  app: string;
  appName: string;
  /** The id it gets: the catalog id when the repository is a catalog app, else the one it has */
  id: string;
  name: string;
  repo: string;
  source: "catalog" | "github";
  /** The version the local app gave its file ("unknown", a version from the file name) */
  version: string;
  /** The release the file belongs to, which becomes that version's name */
  tag: string;
  asset: string;
};

const normal = (digest: string) => digest.trim().toLowerCase();

/** The first release file (newest release first) whose digest the map holds, with what the map holds for it */
export function matchDigest<T>(
  releases: Release[],
  wanted: Map<string, T>,
): { release: Release; asset: Asset; value: T } | undefined {
  for (const release of releases)
    for (const asset of release.assets) {
      const value = asset.digest ? wanted.get(normal(asset.digest)) : undefined;
      if (value !== undefined) return { release, asset, value };
    }
  return undefined;
}

/**
 * Looks through the releases the caller fetched, then through further pages while a page is full, up to
 * MAX_PAGES in all; each page is one request with ETag, so the rate limit of 60 an hour is not spent on this.
 */
export async function searchReleases<T>(
  gh: GithubContext,
  repo: string,
  first: Release[],
  find: (releases: Release[]) => T | undefined,
): Promise<T | undefined> {
  const from = async (page: number, releases: Release[]): Promise<T | undefined> => {
    const found = find(releases);
    if (found !== undefined || page >= MAX_PAGES || releases.length < PER_PAGE) return found;
    const next = await fetchReleasePage(gh, repo, page + 1);
    return next ? from(page + 1, next) : undefined;
  };
  return from(1, first);
}

/** The digests of the versions of apps adopted without a repository */
const localDigests = (apps: InstalledApp[]) =>
  new Map(
    apps
      .filter((app) => app.source === "local" && app.repo === "")
      .flatMap((app) =>
        app.versions.flatMap((version) =>
          version.digest ? [[normal(version.digest), { app, version: version.version }] as const] : [],
        ),
      ),
  );

/**
 * The local app whose file is a release of the repository being installed, so it is updated instead of
 * installed a second time. Nothing when an installed app has the repository already, or no local app has a
 * digest: then no request is made.
 */
export async function recogniseLocal(
  ctx: Context,
  ref: AppRef,
  releases: Release[],
): Promise<Recognised | undefined> {
  const apps = listInstalled(ctx.db);
  const repo = ref.repo.toLowerCase();
  if (apps.some((app) => app.repo.toLowerCase() === repo)) return undefined;
  const wanted = localDigests(apps);
  if (wanted.size === 0) return undefined;
  const found = await searchReleases(ctx.github, ref.repo, releases, (page) => matchDigest(page, wanted));
  if (!found) return undefined;
  const { app, version } = found.value;
  // A catalog app keeps its catalog id, which its page and the update check look it up by
  const entry = ref.entry && !getInstalled(ctx.db, ref.entry.id) ? ref.entry : undefined;
  return {
    app: app.id,
    appName: app.name,
    id: entry?.id ?? app.id,
    name: entry?.name ?? app.name,
    repo: ref.repo,
    source: entry ? "catalog" : "github",
    version,
    tag: found.release.tag,
    asset: found.asset.name,
  };
}

/** The release of a repository a file with this digest belongs to, for adopting it; undefined when none */
export async function releaseOfDigest(
  ctx: Context,
  repo: string,
  digest: string,
): Promise<{ tag: string; asset: string } | undefined> {
  const first = await fetchReleases(ctx.github, repo);
  // The feed lists no files and so no digests
  if (!first.ok || first.value.source === "feed") return undefined;
  const wanted = new Map([[normal(digest), true]]);
  const found = await searchReleases(ctx.github, repo, first.value.releases, (page) =>
    matchDigest(page, wanted),
  );
  return found && { tag: found.release.tag, asset: found.asset.name };
}
