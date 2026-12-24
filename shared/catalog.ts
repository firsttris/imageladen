import { z } from "zod";

/** The fixed list of categories, stored as keys; the interface translates them (PLAN.md, "Categories") */
export const categories = [
  "utilities",
  "development",
  "games",
  "multimedia",
  "office",
  "internet",
  "graphics",
  "ai",
  "science-education",
  "system",
  "other",
] as const;

export const categorySchema = z.enum(categories);
export type Category = z.infer<typeof categorySchema>;

const repoPattern = /^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/;
export const repoSchema = z.string().regex(repoPattern);

/**
 * One app of the catalog (PLAN.md, "Format of an entry"). `icon` and `screenshot` are either absolute URLs or
 * paths relative to the catalog's own URL (`icons/<id>.webp`), so the catalog can move without a rebuild.
 */
export const catalogEntrySchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  summary: z.string(),
  repo: repoSchema,
  category: categorySchema,
  stars: z.number().int().nonnegative(),
  license: z.string().nullable(),
  lastRelease: z.string().nullable(),
  /** When the repository was made (YYYY-MM-DD), for "New" and "Trending"; missing in older catalogs */
  created: z.string().optional(),
  defaultBranch: z.string(),
  readmePath: z.string().nullable(),
  icon: z.string(),
  screenshot: z.string().optional(),
  topics: z.array(z.string()).optional(),
  archived: z.boolean().optional(),
  /** Regular expression that picks the asset when a release has several AppImages (from overrides.json) */
  assetPattern: z.string().optional(),
});
export type CatalogEntry = z.infer<typeof catalogEntrySchema>;

/** Where the catalog's data comes from, with the license of each source and the commit it was built from */
export const catalogSourceSchema = z.object({
  title: z.string(),
  url: z.string(),
  license: z.string(),
  use: z.string(),
  commit: z.string().optional(),
});
export type CatalogSource = z.infer<typeof catalogSourceSchema>;

export const catalogSchema = z.object({
  version: z.literal(1),
  generatedAt: z.string(),
  /** The license of the catalog itself (SPDX); optional, as catalogs built before it was settled lack it */
  license: z.string().optional(),
  sources: z.array(catalogSourceSchema).optional(),
  entries: z.array(catalogEntrySchema),
});
export type Catalog = z.infer<typeof catalogSchema>;

/**
 * Editorial content next to the catalog: the collections (PLAN.md). The app of the week is chosen by the service
 * (server/catalog/week.ts); an `appOfTheWeek` in catalogs published before is ignored.
 */
export const featuredSchema = z.object({
  collections: z.array(
    z.object({
      id: z.string(),
      title: z.record(z.string(), z.string()),
      text: z.record(z.string(), z.string()),
      apps: z.array(z.string()),
    }),
  ),
});
export type Featured = z.infer<typeof featuredSchema>;

/** The file a release embeds: a catalog that carries its collections, as nothing can lie next to it */
export const snapshotSchema = z.object({ featured: featuredSchema.optional() });

/**
 * A client or package not made by those whose service or app it is for: the sources of the catalog begin such a
 * description with "Unofficial"
 */
export const isUnofficial = (entry: CatalogEntry): boolean => /^unofficial\b/i.test(entry.summary);

/** What makes a project established (PLAN.md, "Search"); the service asks the same in SQL (server/catalog/store.ts) */
export const ESTABLISHED = { stars: 10, releasedWithinYears: 2 } as const;

/** The day (YYYY-MM-DD) after which an established project has released, seen from `today` */
export const establishedSince = (today: string): string =>
  `${Number(today.slice(0, 4)) - ESTABLISHED.releasedWithinYears}${today.slice(4)}`;

export const isEstablished = (entry: CatalogEntry, today: string): boolean =>
  !entry.archived &&
  entry.stars >= ESTABLISHED.stars &&
  entry.lastRelease !== null &&
  entry.lastRelease >= establishedSince(today);

export const sorts = ["trending", "popular", "new", "updated", "name"] as const;
export const sortSchema = z.enum(sorts);
export type Sort = z.infer<typeof sortSchema>;

export const searchQuerySchema = z.object({
  q: z.string().optional(),
  category: categorySchema.optional(),
  sort: sortSchema.optional(),
  /** Only established projects (`isEstablished`); a string in the address, a boolean from the command line */
  established: z.union([z.boolean(), z.stringbool()]).optional(),
  limit: z.coerce.number().int().min(1).max(500).optional(),
  offset: z.coerce.number().int().min(0).optional(),
});
export type SearchQuery = z.infer<typeof searchQuerySchema>;

export const searchResultSchema = z.object({
  total: z.number(),
  entries: z.array(catalogEntrySchema),
  /** What was searched for instead of a mistyped text */
  corrected: z.string().optional(),
});
export type SearchResult = z.infer<typeof searchResultSchema>;

/**
 * Icons and screenshots may be relative to the catalog. Against a remote catalog they become absolute URLs;
 * against a local one they become `localPrefix` + path, served by the service from the catalog's folder
 * (without a prefix, file URLs, for the command line).
 */
export function resolveAssets(entry: CatalogEntry, base: string, localPrefix?: string): CatalogEntry {
  const resolveOne = (path: string) => {
    if (/^https?:\/\//.test(path)) return path;
    return base.startsWith("file:") && localPrefix !== undefined
      ? `${localPrefix}${path}`
      : new URL(path, base).href;
  };
  return {
    ...entry,
    icon: resolveOne(entry.icon),
    ...(entry.screenshot ? { screenshot: resolveOne(entry.screenshot) } : {}),
  };
}
