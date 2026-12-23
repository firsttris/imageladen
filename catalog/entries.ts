import type { CatalogEntry, Featured } from "../shared/catalog.ts";
import { isoWeek, rotateForWeek } from "../shared/week.ts";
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
    ...(info?.createdAt ? { created: info.createdAt } : {}),
    ...(override.assetPattern ? { assetPattern: override.assetPattern } : {}),
  };
}

/** Only apps that are in the catalog; a collection left empty goes */
export function filterFeatured(featured: Featured, ids: Set<string>): Featured {
  const collections = featured.collections
    .map((collection) => ({ ...collection, apps: collection.apps.filter((id) => ids.has(id)) }))
    .filter((collection) => collection.apps.length > 0);
  return { collections };
}

/** Discover has room for this many collection cards beside the app of the week */
const COLLECTIONS_PER_WEEK = 2;

/**
 * The collections of a day's week, by turns. The build chooses, not the app: every installed version shows all
 * the collections that are published
 */
export const featuredOfWeek = (featured: Featured, day: Date): Featured => ({
  collections: rotateForWeek(featured.collections, isoWeek(day).monday, COLLECTIONS_PER_WEEK),
});

/** The hyphen-separated start all ids share: "affine" for "affine-beta" and "affine-canary" */
const sharedStart = (ids: string[]): string => {
  const [first = [], ...rest] = ids.map((id) => id.split("-"));
  const length = first.findIndex((part, index) => rest.some((parts) => parts[index] !== part));
  return first.slice(0, length === -1 ? first.length : length).join("-");
};

/**
 * "nvim-nightly" next to "nvim" → "Nightly". The base is the shortest sibling the id starts with, so "nvim-dev-nightly"
 * is "Dev-nightly" and not "Nightly" again; without one it is the start all siblings share ("affine-beta" next to
 * "affine-canary"). Undefined when the id is that base.
 */
const variantOf = (id: string, ids: string[]): string | undefined => {
  const base = ids.filter((other) => id.startsWith(`${other}-`)).sort((a, b) => a.length - b.length)[0];
  const start = base ?? sharedStart(ids);
  const suffix = start && id.startsWith(`${start}-`) ? id.slice(start.length + 1) : undefined;
  return suffix ? suffix.charAt(0).toUpperCase() + suffix.slice(1) : undefined;
};

/**
 * AM lists the builds of one repository as apps of their own (`nvim`, `nvim-nightly`), which then share a name.
 * The variant gets its build in brackets, "Neovim (Nightly)", so lists can tell them apart.
 */
export function nameVariants(entries: CatalogEntry[]): CatalogEntry[] {
  const byRepo = Map.groupBy(entries, (entry) => `${entry.repo.toLowerCase()}\n${entry.name}`);
  return entries.map((entry) => {
    const siblings = byRepo.get(`${entry.repo.toLowerCase()}\n${entry.name}`) ?? [];
    if (siblings.length < 2) return entry;
    const variant = variantOf(
      entry.id,
      siblings.map((sibling) => sibling.id),
    );
    return variant ? { ...entry, name: `${entry.name} (${variant})` } : entry;
  });
}
