import { and, asc, desc, eq, inArray, type SQL, sql } from "drizzle-orm";
import {
  type Catalog,
  type CatalogEntry,
  catalogEntrySchema,
  type SearchQuery,
  type SearchResult,
} from "../../shared/catalog.ts";
import type { Db } from "../db/client.ts";
import { catalogEntries, catalogMeta } from "../db/schema.ts";

/**
 * The catalog in SQLite: loaded once per new `generatedAt`, searched with FTS5 over name, description and
 * repository (PLAN.md, "Search"). Results come back as the entries of catalog.json.
 */

export function loadedVersion(db: Db): string | undefined {
  return db.select().from(catalogMeta).where(eq(catalogMeta.key, "generatedAt")).get()?.value;
}

const setMeta = (db: Db, key: string, value: string) =>
  db
    .insert(catalogMeta)
    .values({ key, value })
    .onConflictDoUpdate({ target: catalogMeta.key, set: { value } })
    .run();

/**
 * Replaces the stored catalog when it is a different one; returns whether it did. The source is always
 * recorded: the same catalog can come from another place (the snapshot, then its published URL), and relative
 * icons resolve against the source.
 */
export function syncCatalog(db: Db, catalog: Catalog, source: string): boolean {
  if (loadedVersion(db) === catalog.generatedAt) {
    setMeta(db, "source", source);
    return false;
  }
  const sqlite = db.$client;
  sqlite.transaction(() => {
    db.delete(catalogEntries).run();
    sqlite.run("DELETE FROM catalog_fts");
    const insertFts = sqlite.prepare("INSERT INTO catalog_fts (id, name, summary, repo) VALUES (?, ?, ?, ?)");
    for (const entry of catalog.entries) {
      db.insert(catalogEntries)
        .values({
          id: entry.id,
          name: entry.name,
          summary: entry.summary,
          repo: entry.repo,
          category: entry.category,
          stars: entry.stars,
          lastRelease: entry.lastRelease,
          created: entry.created ?? null,
          data: JSON.stringify(entry),
        })
        .run();
      insertFts.run(entry.id, entry.name, entry.summary, entry.repo.replace("/", " "));
    }
    setMeta(db, "generatedAt", catalog.generatedAt);
    setMeta(db, "source", source);
  })();
  return true;
}

/** Each word of the input as a quoted prefix term, so FTS5 syntax in the input is taken as text */
export function ftsQuery(text: string): string | undefined {
  const words = text
    .toLowerCase()
    .split(/[^\p{L}\p{N}]+/u)
    .filter(Boolean);
  return words.length === 0 ? undefined : words.map((word) => `"${word}"*`).join(" ");
}

export const parse = (data: string): CatalogEntry => catalogEntrySchema.parse(JSON.parse(data));

/** Ids matching the text, best first (name weighs most, then repository, then description) */
function matchingIds(db: Db, text: string): string[] {
  const query = ftsQuery(text);
  if (!query) return [];
  return db.$client
    .query<{ id: string }, [string]>(
      "SELECT id FROM catalog_fts WHERE catalog_fts MATCH ? ORDER BY bm25(catalog_fts, 0, 10, 1, 4) LIMIT 2000",
    )
    .all(query)
    .map((row) => row.id);
}

/** The orders of the sorts; `today` (YYYY-MM-DD) is passed in so "Trending" can be tested on fixed dates */
const order = (sort: NonNullable<SearchQuery["sort"]>, today: string): SQL[] => {
  switch (sort) {
    case "popular":
      return [desc(catalogEntries.stars), asc(catalogEntries.name)];
    case "updated":
      return [
        sql`${catalogEntries.lastRelease} IS NULL`,
        desc(catalogEntries.lastRelease),
        desc(catalogEntries.stars),
      ];
    case "name":
      return [sql`${catalogEntries.name} COLLATE NOCASE`];
    // Newly made repositories first; those the catalog has no date for come last
    case "new":
      return [
        sql`${catalogEntries.created} IS NULL`,
        desc(catalogEntries.created),
        desc(catalogEntries.stars),
      ];
    // Stars per day of age among apps released in the last 60 days: a young project many people starred rises
    // over an old one with more stars; the 30 days keep last week's repository from leading on a few stars
    case "trending":
      return [
        sql`${catalogEntries.lastRelease} IS NULL OR ${catalogEntries.lastRelease} < date(${today}, '-60 days')`,
        sql`${catalogEntries.stars} * 1.0 / (julianday(${today}) - julianday(coalesce(${catalogEntries.created}, '2008-01-01')) + 30) DESC`,
        desc(catalogEntries.stars),
      ];
  }
};

/**
 * Search and browse. With a text and no sort the order is relevance; without a text it is popularity.
 */
export function searchCatalog(
  db: Db,
  { q, category, sort, limit = 50, offset = 0 }: SearchQuery,
  today = new Date().toISOString().slice(0, 10),
): SearchResult {
  const ids = q?.trim() ? matchingIds(db, q) : undefined;
  if (ids?.length === 0) return { total: 0, entries: [] };
  const where = and(
    ids ? inArray(catalogEntries.id, ids) : undefined,
    category ? eq(catalogEntries.category, category) : undefined,
  );
  const rows = db
    .select({ id: catalogEntries.id, data: catalogEntries.data })
    .from(catalogEntries)
    .where(where)
    .orderBy(...order(sort ?? "popular", today))
    .all();
  const rank = new Map(ids?.map((id, i) => [id, i]));
  const ordered =
    ids && !sort ? rows.toSorted((a, b) => (rank.get(a.id) ?? 0) - (rank.get(b.id) ?? 0)) : rows;
  return {
    total: ordered.length,
    entries: ordered.slice(offset, offset + limit).map((row) => parse(row.data)),
  };
}

export function getEntry(db: Db, id: string): CatalogEntry | undefined {
  const row = db
    .select({ data: catalogEntries.data })
    .from(catalogEntries)
    .where(eq(catalogEntries.id, id))
    .get();
  return row ? parse(row.data) : undefined;
}

export function findByRepo(db: Db, repo: string): CatalogEntry | undefined {
  const row = db
    .select({ data: catalogEntries.data })
    .from(catalogEntries)
    .where(sql`lower(${catalogEntries.repo}) = ${repo.toLowerCase()}`)
    .orderBy(desc(catalogEntries.stars))
    .get();
  return row ? parse(row.data) : undefined;
}

export function categoryCounts(db: Db): Record<string, number> {
  const rows = db
    .select({ category: catalogEntries.category, count: sql<number>`count(*)` })
    .from(catalogEntries)
    .groupBy(catalogEntries.category)
    .all();
  return Object.fromEntries(rows.map((row) => [row.category, row.count]));
}
