import { and, desc, gte, sql } from "drizzle-orm";
import type { CatalogEntry } from "../../shared/catalog.ts";
import type { Db } from "../db/client.ts";
import { catalogEntries } from "../db/schema.ts";
import { parse } from "./store.ts";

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

/**
 * The app of the week for a day. Candidates are apps with a screenshot, at least 1,000 stars and a release in the
 * 90 days before the week's Monday (so the candidates stay the same all week), not archived; when no app fits, the
 * 50 with the most stars, so the page always shows one
 */
export function appOfTheWeek(db: Db, day: Date): CatalogEntry | undefined {
  const { week, monday } = isoWeek(day);
  const since = new Date(monday.getTime() - WEEK_RULES.releasedWithinDays * 86_400_000)
    .toISOString()
    .slice(0, 10);
  const shown = (entry: CatalogEntry) => !entry.archived;
  const recent = db
    .select({ data: catalogEntries.data })
    .from(catalogEntries)
    .where(and(gte(catalogEntries.stars, WEEK_RULES.stars), gte(catalogEntries.lastRelease, since)))
    .all()
    .map((row) => parse(row.data))
    .filter((entry) => shown(entry) && entry.screenshot);
  const fallback = () =>
    db
      .select({ data: catalogEntries.data })
      .from(catalogEntries)
      .orderBy(desc(catalogEntries.stars), sql`${catalogEntries.id}`)
      .limit(WEEK_RULES.fallbackTop)
      .all()
      .map((row) => parse(row.data))
      .filter(shown);
  return pickForWeek(recent.length > 0 ? recent : fallback(), week);
}
