import { and, desc, gte, sql } from "drizzle-orm";
import type { CatalogEntry } from "../../shared/catalog.ts";
import { chooseWeekApp, isoWeek, isWeekCandidate, WEEK_RULES, weekSince } from "../../shared/week.ts";
import type { Db } from "../db/client.ts";
import { catalogEntries } from "../db/schema.ts";
import { parse } from "./store.ts";

/**
 * The app of the week for a day. Candidates are apps with a screenshot, at least 1,000 stars and a release in the
 * 90 days before the week's Monday (so the candidates stay the same all week), not archived; when no app fits, the
 * 50 with the most stars, so the page always shows one
 */
export function appOfTheWeek(db: Db, day: Date): CatalogEntry | undefined {
  const { week, monday } = isoWeek(day);
  const since = weekSince(monday);
  // SQL narrows the rows down; the rule itself is isWeekCandidate, shared with the demo
  const recent = db
    .select({ data: catalogEntries.data })
    .from(catalogEntries)
    .where(and(gte(catalogEntries.stars, WEEK_RULES.stars), gte(catalogEntries.lastRelease, since)))
    .all()
    .map((row) => parse(row.data))
    .filter((entry) => isWeekCandidate(entry, since));
  const fallback = () =>
    db
      .select({ data: catalogEntries.data })
      .from(catalogEntries)
      .orderBy(desc(catalogEntries.stars), sql`${catalogEntries.id}`)
      .limit(WEEK_RULES.fallbackTop)
      .all()
      .map((row) => parse(row.data));
  return chooseWeekApp(recent, fallback, week);
}
