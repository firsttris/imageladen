import type { CatalogEntry, Featured } from "../shared/catalog.ts";
import type { AmApp } from "./am.ts";
import { categorize } from "./categories.ts";
import type { RepoInfo } from "./github.ts";
import type { HubApp } from "./hub.ts";
import type { Override } from "./overrides.ts";

/** An AM app with what the sources say about it, before it becomes a catalog entry */
export type Candidate = AmApp & { repo: string; hub?: HubApp; info?: RepoInfo | null; hasAmIcon: boolean };

export type Dropped = "blocked" | "repo_missing" | "no_github_data" | "no_appimage";

/** "bruno" → "Bruno"; names with capitals of their own stay as they are */
const displayName = (name: string): string =>
  name === name.toLowerCase() ? name.charAt(0).toUpperCase() + name.slice(1) : name;

/**
 * Builds one entry (PLAN.md, "Catalog build", steps 2 to 4). Without GitHub data (`offline`) the entry gets
 * empty repository facts, for local runs; otherwise a repository that is gone or has no AppImage in its recent
 * releases is left out, and an archived one is marked.
 */
export function toEntry(
  candidate: Candidate,
  override: Override = {},
  offline = false,
): CatalogEntry | { dropped: Dropped } {
  if (override.blocked) return { dropped: "blocked" };
  const { info, hub } = candidate;
  if (info === null) return { dropped: "repo_missing" };
  if (info === undefined && !offline) return { dropped: "no_github_data" };
  if (info && !info.hasAppImage) return { dropped: "no_appimage" };
  const repoName = info?.name ?? candidate.repo.split("/")[1] ?? candidate.id;
  const entry: CatalogEntry = {
    id: candidate.id,
    name: override.name ?? hub?.name ?? displayName(repoName),
    summary: candidate.summary || info?.description || "",
    repo: info?.repo ?? candidate.repo,
    category:
      override.category ??
      categorize(
        hub?.desktopCategories ?? [],
        info?.topics ?? [],
        candidate.summary || info?.description || "",
      ),
    stars: info?.stars ?? 0,
    license: info?.license ?? hub?.license ?? null,
    lastRelease: info?.lastRelease ?? null,
    defaultBranch: info?.defaultBranch ?? "main",
    readmePath: info ? info.readmePath : "README.md",
    icon:
      override.icon ??
      (candidate.hasAmIcon
        ? `icons/${candidate.id}.webp`
        : (hub?.icon ?? info?.avatar ?? `https://github.com/${candidate.repo.split("/")[0]}.png`)),
  };
  const screenshot = override.screenshot ?? hub?.screenshot;
  return {
    ...entry,
    ...(screenshot ? { screenshot } : {}),
    ...(info?.topics.length ? { topics: info.topics } : {}),
    ...(info?.archived ? { archived: true } : {}),
    ...(override.assetPattern ? { assetPattern: override.assetPattern } : {}),
  };
}

/** Only apps that are in the catalog; a collection left empty goes */
export function filterFeatured(featured: Featured, ids: Set<string>): Featured {
  const appOfTheWeek =
    featured.appOfTheWeek && ids.has(featured.appOfTheWeek.id) ? featured.appOfTheWeek : undefined;
  const collections = featured.collections
    .map((collection) => ({ ...collection, apps: collection.apps.filter((id) => ids.has(id)) }))
    .filter((collection) => collection.apps.length > 0);
  return { ...(appOfTheWeek ? { appOfTheWeek } : {}), collections };
}
