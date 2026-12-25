import { and, asc, desc, eq, type SQL, sql } from "drizzle-orm";
import {
  type Catalog,
  type CatalogEntry,
  catalogEntrySchema,
  ESTABLISHED,
  establishedSince,
  type SearchQuery,
  type SearchResult,
} from "../../shared/catalog.ts";
import { correctWords, type KnownWord, termOf, wordsOf } from "../../shared/search-terms.ts";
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

type Row = Omit<typeof catalogEntries.$inferSelect, "data">;

const rowOf = (entry: CatalogEntry): Row & { data: string } => ({
  id: entry.id,
  name: entry.name,
  summary: entry.summary,
  repo: entry.repo,
  category: entry.category,
  stars: entry.stars,
  lastRelease: entry.lastRelease,
  created: entry.created ?? null,
  data: JSON.stringify(entry),
});

/** Removes the rows of the full-text index with these ids; found by one pass, as the index does not index ids */
function dropFromIndex(db: Db, ids: Set<string>): void {
  const indexed = db.$client.query<{ rowid: number; id: string }, []>("SELECT rowid, id FROM catalog_fts");
  const drop = db.$client.prepare("DELETE FROM catalog_fts WHERE rowid = ?");
  for (const row of indexed.all().filter((row) => ids.has(row.id))) drop.run(row.rowid);
}

/** Writes the entries that differ from the stored ones: most nights only some stars do, and hardly ever a text */
function writeChanges(db: Db, entries: CatalogEntry[]): void {
  const stored = new Map(
    db
      .select()
      .from(catalogEntries)
      .all()
      .map((row) => [row.id, row]),
  );
  const rows = entries.map(rowOf);
  const kept = new Set(rows.map((row) => row.id));
  const gone = [...stored.keys()].filter((id) => !kept.has(id));
  const changed = rows.filter((row) => stored.get(row.id)?.data !== row.data);
  const worded = changed.filter((row) => {
    const old = stored.get(row.id);
    return !old || old.name !== row.name || old.summary !== row.summary || old.repo !== row.repo;
  });
  // Prepared once: building the query anew for each of the 10,000 entries held the service up noticeably
  const remove = db.$client.prepare("DELETE FROM catalog_entries WHERE id = ?");
  const write = db.$client.prepare(
    `INSERT OR REPLACE INTO catalog_entries
      (id, name, summary, repo, category, stars, last_release, created, data) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  );
  const index = db.$client.prepare("INSERT INTO catalog_fts (id, name, summary, repo) VALUES (?, ?, ?, ?)");
  const outdated = new Set([...gone, ...worded.filter((row) => stored.has(row.id)).map((row) => row.id)]);
  if (outdated.size > 0) dropFromIndex(db, outdated);
  for (const id of gone) remove.run(id);
  for (const row of changed)
    write.run(
      row.id,
      row.name,
      row.summary,
      row.repo,
      row.category,
      row.stars,
      row.lastRelease,
      row.created,
      row.data,
    );
  for (const row of worded) index.run(row.id, row.name, row.summary, row.repo.replace("/", " "));
}

/**
 * Brings the stored catalog up to a different one; returns whether it was one. The source is always
 * recorded: the same catalog can come from another place (the snapshot, then its published URL), and relative
 * icons resolve against the source.
 */
export function syncCatalog(db: Db, catalog: Catalog, source: string): boolean {
  if (loadedVersion(db) === catalog.generatedAt) {
    setMeta(db, "source", source);
    return false;
  }
  // Immediate: it reads before it writes, and a write of another process in between would fail it at once, busy
  // timeout or not
  db.$client
    .transaction(() => {
      writeChanges(db, catalog.entries);
      setMeta(db, "generatedAt", catalog.generatedAt);
      setMeta(db, "source", source);
    })
    .immediate();
  return true;
}

/**
 * The words as an FTS5 query: each a quoted prefix term, so FTS5 syntax in the input is taken as text, with what the
 * catalog calls it beside it (`termOf`)
 */
export function ftsQuery(words: string[]): string | undefined {
  const all = (beginnings: string[]) => `(${beginnings.map((word) => `"${word}"*`).join(" AND ")})`;
  const terms = words.map((word) => `(${termOf(word).map(all).join(" OR ")})`);
  return terms.length === 0 ? undefined : terms.join(" AND ");
}

/** The search text's words, a mistyped one corrected from the words of the full-text index (`catalog_words`) */
function searchWords(db: Db, words: string[]): string[] {
  const isKnown = (word: string) =>
    db.$client
      .query("SELECT 1 FROM catalog_words WHERE term >= ?1 AND term < ?1 || char(1114111) LIMIT 1")
      .get(word) !== null;
  const known = () =>
    db.$client.query<KnownWord, []>("SELECT term AS word, doc AS apps FROM catalog_words").all();
  return correctWords(words, isKnown, known);
}

export const parse = (data: string): CatalogEntry => catalogEntrySchema.parse(JSON.parse(data));

/**
 * How well an app fits the text, lowest first as `bm25` counts: a word in the name weighs most, then the repository
 * and the description. The stars multiply it, on a logarithmic scale, as words alone put a wrapper with eight stars
 * before the browser people look for; an app called exactly like the text counts double, however few it has.
 * Weighed on the published catalog with everyday searches (browser, password, terminal, 3d …), 2026-12-24.
 */
const relevance = (text: string): SQL => sql`
  bm25(catalog_fts, 0, 10, 2, 2)
  * (1 + ln(1 + ${catalogEntries.stars}))
  * (CASE WHEN lower(${catalogEntries.name}) = ${text} OR ${catalogEntries.id} = ${text} THEN 2 ELSE 1 END)`;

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

/** `isEstablished` in SQL, so a page of the results is counted and cut among the ones shown */
const isEstablishedSql = (today: string): SQL => sql`
  ${catalogEntries.stars} >= ${ESTABLISHED.stars}
  AND ${catalogEntries.lastRelease} >= ${establishedSince(today)}
  AND coalesce(json_extract(${catalogEntries.data}, '$.archived'), 0) = 0`;

/**
 * Search and browse. With a text and no sort the order is relevance; without a text it is popularity.
 */
export function searchCatalog(
  db: Db,
  { q, category, sort, established, limit = 50, offset = 0 }: SearchQuery,
  today = new Date().toISOString().slice(0, 10),
): SearchResult {
  const given = wordsOf(q ?? "");
  if (q?.trim() && given.length === 0) return { total: 0, entries: [] };
  const words = searchWords(db, given);
  const corrected = words.join(" ") === given.join(" ") ? undefined : words.join(" ");
  const text = corrected ?? (q ?? "").trim().toLowerCase();
  const match = ftsQuery(words);
  const from = match
    ? sql`${catalogEntries} JOIN catalog_fts ON catalog_fts.id = ${catalogEntries.id}`
    : sql`${catalogEntries}`;
  const where = and(
    sql`1`,
    match ? sql`catalog_fts MATCH ${match}` : undefined,
    category ? eq(catalogEntries.category, category) : undefined,
    established ? isEstablishedSql(today) : undefined,
  );
  // The id settles what is equal otherwise, so a page never repeats an app of the one before
  const orders = [
    ...(match && !sort ? [relevance(text)] : order(sort ?? "popular", today)),
    catalogEntries.id,
  ];
  const [count] = db.all<{ total: number }>(sql`SELECT count(*) AS total FROM ${from} WHERE ${where}`);
  const rows = db.all<{ data: string }>(sql`
    SELECT ${catalogEntries.data} AS data FROM ${from} WHERE ${where}
    ORDER BY ${sql.join(orders, sql`, `)} LIMIT ${limit} OFFSET ${offset}`);
  const entries = rows.map((row) => parse(row.data));
  return { total: count?.total ?? 0, entries, ...(corrected && entries.length > 0 ? { corrected } : {}) };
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
