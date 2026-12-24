import type { CatalogEntry, SearchQuery, SearchResult } from "../../shared/catalog.ts";

/**
 * The catalog search of the service (server/catalog/store.ts) for the demo, over the entries in memory: every
 * word of the text must begin a word of the name, the repository or the description; name weighs most.
 */

const words = (text: string) =>
  text
    .toLowerCase()
    .split(/[^\p{L}\p{N}]+/u)
    .filter(Boolean);

/**
 * How well an entry matches the words: 0 when one of them is missing. Name 10, repository and description 2 each,
 * times its stars on a logarithmic scale, double for an app called exactly so, as in the service
 */
export function relevance(entry: CatalogEntry, query: string[]): number {
  const fields = [
    { words: words(entry.name), weight: 10 },
    { words: words(entry.repo), weight: 2 },
    { words: words(entry.summary), weight: 2 },
  ];
  const scores = query.map((term) =>
    fields.reduce(
      (sum, field) => sum + (field.words.some((word) => word.startsWith(term)) ? field.weight : 0),
      0,
    ),
  );
  if (scores.includes(0)) return 0;
  const exact = words(entry.name).join(" ") === query.join(" ") || entry.id === query.join(" ");
  return scores.reduce((sum, score) => sum + score, 0) * (1 + Math.log(1 + entry.stars)) * (exact ? 2 : 1);
}

const DAY = 86_400_000;
const byStars = (a: CatalogEntry, b: CatalogEntry) => b.stars - a.stars;
/** Entries without the value last, then the newest first */
const newestFirst =
  (value: (entry: CatalogEntry) => string | null | undefined) => (a: CatalogEntry, b: CatalogEntry) =>
    Number(!value(a)) - Number(!value(b)) || (value(b) ?? "").localeCompare(value(a) ?? "") || byStars(a, b);

/** Stars per day of age among apps released in the last 60 days, as the service orders "Trending" */
function trending(today: string) {
  const now = Date.parse(today);
  const recent = (entry: CatalogEntry) =>
    entry.lastRelease !== null && Date.parse(entry.lastRelease) >= now - 60 * DAY;
  const rate = (entry: CatalogEntry) =>
    entry.stars / ((now - Date.parse(entry.created ?? "2008-01-01")) / DAY + 30);
  return (a: CatalogEntry, b: CatalogEntry) =>
    Number(!recent(a)) - Number(!recent(b)) || rate(b) - rate(a) || byStars(a, b);
}

const ORDERS: Record<
  NonNullable<SearchQuery["sort"]>,
  (today: string) => (a: CatalogEntry, b: CatalogEntry) => number
> = {
  popular: () => (a, b) => byStars(a, b) || a.name.localeCompare(b.name),
  updated: () => newestFirst((entry) => entry.lastRelease),
  name: () => (a, b) => a.name.toLowerCase().localeCompare(b.name.toLowerCase()),
  new: () => newestFirst((entry) => entry.created),
  trending,
};

/** Search and browse; with a text and no sort the order is relevance, without a text it is popularity */
export function searchEntries(
  entries: readonly CatalogEntry[],
  { q, category, sort, limit = 50, offset = 0 }: SearchQuery,
  today = new Date().toISOString().slice(0, 10),
): SearchResult {
  const query = words(q ?? "");
  const scored = entries
    .filter((entry) => !category || entry.category === category)
    .map((entry) => ({ entry, score: query.length > 0 ? relevance(entry, query) : 1 }))
    .filter((item) => item.score > 0);
  const order = ORDERS[sort ?? "popular"](today);
  const sorted =
    query.length > 0 && !sort
      ? scored.toSorted((a, b) => b.score - a.score || byStars(a.entry, b.entry))
      : scored.toSorted((a, b) => order(a.entry, b.entry));
  return { total: sorted.length, entries: sorted.slice(offset, offset + limit).map((item) => item.entry) };
}

export const categoryCounts = (entries: readonly CatalogEntry[]): Record<string, number> =>
  entries.reduce<Record<string, number>>((counts, entry) => {
    counts[entry.category] = (counts[entry.category] ?? 0) + 1;
    return counts;
  }, {});
