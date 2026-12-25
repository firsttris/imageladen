import {
  closeSync,
  existsSync,
  ftruncateSync,
  openSync,
  readdirSync,
  readSync,
  rmSync,
  statSync,
  writeSync,
} from "node:fs";
import { join } from "node:path";
import { desc, lt, notInArray } from "drizzle-orm";
import type { Context } from "./context.ts";
import { httpCache } from "./db/schema.ts";
import { dropOldParts } from "./installer/parts.ts";
import { readSettings } from "./settings/index.ts";

/**
 * What would otherwise grow for good: GitHub's answers in the database, the output of started apps and
 * downloads nobody went on with. Runs when
 * the service starts and with the daily check (PLAN.md, "Layout on disk").
 */

const CACHE_MAX_AGE_MS = 30 * 24 * 60 * 60 * 1000;
/** A README or a release list each: far more than anyone reads in a month, and a bound for a long browse */
const CACHE_MAX_ENTRIES = 1000;

const LOG_MAX_BYTES = 1024 * 1024;
/** What stays of a log that got too long: its end, which says what happened last */
const LOG_KEPT_BYTES = 128 * 1024;

export const logFolder = (ctx: Context) => join(ctx.paths.data, "logs");

/** Drops answers not asked for in a month, and the oldest beyond the limit; freed space is used again */
function pruneCache(ctx: Context, now: number, maxEntries: number): void {
  ctx.db
    .delete(httpCache)
    .where(lt(httpCache.fetchedAt, now - CACHE_MAX_AGE_MS))
    .run();
  const newest = ctx.db
    .select({ url: httpCache.url })
    .from(httpCache)
    .orderBy(desc(httpCache.fetchedAt))
    .limit(maxEntries);
  ctx.db.delete(httpCache).where(notInArray(httpCache.url, newest)).run();
}

/** Keeps the end of a log in place: the app may still be writing to it, always at its end (`openApp`) */
function trimLog(file: string): void {
  const { size } = statSync(file);
  if (size <= LOG_MAX_BYTES) return;
  const fd = openSync(file, "r+");
  try {
    const end = new Uint8Array(LOG_KEPT_BYTES);
    const read = readSync(fd, end, 0, end.length, size - LOG_KEPT_BYTES);
    ftruncateSync(fd, 0);
    writeSync(fd, end, 0, read, 0);
  } finally {
    closeSync(fd);
  }
}

const logsIn = (folder: string): string[] => {
  try {
    return readdirSync(folder).filter((name) => name.endsWith(".log"));
  } catch {
    return [];
  }
};

/** Long enough to go on with a large download after a week away; what is older nobody comes back to */
const PART_MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;

/** The copy of the catalog versions up to 0.0.14 kept beside the database, which holds all of it */
function dropCatalogCopy(folder: string): void {
  const note = join(folder, "catalog.meta.json");
  if (!existsSync(note)) return;
  rmSync(join(folder, "catalog.json"), { force: true });
  rmSync(note);
}

/** Never stands in the way of what it runs next to: what cannot be tidied up now is left for the next time */
export function tidyUp(ctx: Context, now = Date.now(), maxEntries = CACHE_MAX_ENTRIES): void {
  try {
    pruneCache(ctx, now, maxEntries);
    for (const name of logsIn(logFolder(ctx))) trimLog(join(logFolder(ctx), name));
    dropCatalogCopy(ctx.paths.data);
    dropOldParts(
      readSettings(ctx.db, ctx.paths.home).installFolder,
      join(ctx.paths.data, "locks"),
      now - PART_MAX_AGE_MS,
    );
  } catch (error) {
    console.error(`tidying up: ${(error as Error).message}`);
  }
}
