import type { CatalogEntry } from "./catalog.ts";

/**
 * The app of the week, chosen without anyone picking it (PLAN.md, "Editorial content"): every week another app
 * from those worth showing, the same one all week and on every computer, with nothing stored.
 */

/** The ISO week of a day, as `2026-W52`, and the Monday it starts on (UTC) */
export function isoWeek(day: Date): { week: string; monday: Date } {
  const date = new Date(Date.UTC(day.getUTCFullYear(), day.getUTCMonth(), day.getUTCDate()));
  const weekday = date.getUTCDay() || 7;
  const monday = new Date(date.getTime() - (weekday - 1) * 86_400_000);
  // The week belongs to the year of its Thursday
  const thursday = new Date(monday.getTime() + 3 * 86_400_000);
  const yearStart = Date.UTC(thursday.getUTCFullYear(), 0, 1);
  const number = Math.floor((thursday.getTime() - yearStart) / 86_400_000 / 7) + 1;
  return { week: `${thursday.getUTCFullYear()}-W${String(number).padStart(2, "0")}`, monday };
}

/** FNV-1a, 32 bits: a stable number for a text, the same in every run */
function hash(text: string): number {
  // let: the running hash, folded over the characters
  let value = 0x811c9dc5;
  for (const char of text) {
    value ^= char.codePointAt(0) ?? 0;
    value = Math.imul(value, 0x01000193) >>> 0;
  }
  return value;
}

/**
 * The candidate with the highest hash of week and id (rendezvous hashing): random from week to week, yet an app
 * joining or leaving the candidates changes the week's pick only when it is that app, so a catalog update in the
 * middle of a week keeps the app of the week
 */
export function pickForWeek<T extends { id: string }>(candidates: readonly T[], week: string): T | undefined {
  return candidates.reduce<T | undefined>((best, candidate) => {
    if (!best) return candidate;
    return hash(`${week}:${candidate.id}`) > hash(`${week}:${best.id}`) ? candidate : best;
  }, undefined);
}

/** Stars an app needs to be the app of the week, and how recent its last release must be */
export const WEEK_RULES = { stars: 1000, releasedWithinDays: 90, fallbackTop: 50 } as const;

/** The first day a candidate's last release may have, for the week starting on `monday` */
export const weekSince = (monday: Date): string =>
  new Date(monday.getTime() - WEEK_RULES.releasedWithinDays * 86_400_000).toISOString().slice(0, 10);

/** An app worth showing as the app of the week: a screenshot, enough stars, a recent release, not archived */
export const isWeekCandidate = (entry: CatalogEntry, since: string): boolean =>
  !entry.archived &&
  Boolean(entry.screenshot) &&
  entry.stars >= WEEK_RULES.stars &&
  entry.lastRelease !== null &&
  entry.lastRelease >= since;

/** The pick among the candidates; when there are none, among the apps with the most stars that are not archived */
export const chooseWeekApp = (
  candidates: readonly CatalogEntry[],
  mostStarred: () => readonly CatalogEntry[],
  week: string,
): CatalogEntry | undefined =>
  pickForWeek(candidates.length > 0 ? candidates : mostStarred().filter((entry) => !entry.archived), week);

/**
 * The week's `count` items of a list, in turn: each comes up once before the first comes again, and the next week
 * shows others (a hash, as for the app of the week, could repeat one while another waits for months)
 */
export function rotateForWeek<T>(items: readonly T[], monday: Date, count: number): T[] {
  if (items.length <= count) return [...items];
  const start = Math.floor(monday.getTime() / (7 * 86_400_000)) * count;
  return Array.from({ length: count }, (_, index) => items[(start + index) % items.length] as T);
}
