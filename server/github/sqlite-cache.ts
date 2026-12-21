import { eq } from "drizzle-orm";
import type { Db } from "../db/client.ts";
import { httpCache } from "../db/schema.ts";
import type { HttpCache } from "./http.ts";

/** The service's ETag cache of GitHub answers, in SQLite */
export const sqliteCache = (db: Db): HttpCache => ({
  get: (url) => db.select().from(httpCache).where(eq(httpCache.url, url)).get(),
  put: (url, entry) =>
    db
      .insert(httpCache)
      .values({ url, ...entry })
      .onConflictDoUpdate({ target: httpCache.url, set: entry })
      .run(),
});
