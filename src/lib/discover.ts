import type { CatalogEntry } from "../../shared/catalog.ts";

/**
 * The first `count` entries with one per repository: the builds of one project (`nvim`, `nvim-nightly`) would
 * otherwise take two places on Discover.
 */
export function onePerRepo(entries: CatalogEntry[], count: number): CatalogEntry[] {
  const seen = new Set<string>();
  return entries
    .filter((entry) => {
      const repo = entry.repo.toLowerCase();
      if (seen.has(repo)) return false;
      seen.add(repo);
      return true;
    })
    .slice(0, count);
}

/** The picture for a hero card: the README's first, else the catalog's screenshot */
export const heroPicture = (readmeImages: { src: string }[], entry: CatalogEntry): string | undefined =>
  readmeImages[0]?.src ?? entry.screenshot;
