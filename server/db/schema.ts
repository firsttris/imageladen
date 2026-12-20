import { index, integer, sqliteTable, text } from "drizzle-orm/sqlite-core";

/** Settings as key and JSON value; validated with Zod where they are read */
export const settings = sqliteTable("settings", {
  key: text("key").primaryKey(),
  value: text("value").notNull(),
});

/** The catalog as last loaded; `data` is the entry as JSON, the other columns are for filtering and sorting */
export const catalogEntries = sqliteTable(
  "catalog_entries",
  {
    id: text("id").primaryKey(),
    name: text("name").notNull(),
    summary: text("summary").notNull(),
    repo: text("repo").notNull(),
    category: text("category").notNull(),
    stars: integer("stars").notNull(),
    lastRelease: text("last_release"),
    data: text("data").notNull(),
  },
  (table) => [index("catalog_category").on(table.category), index("catalog_repo").on(table.repo)],
);

/** Facts about the loaded catalog: `generatedAt`, `source` */
export const catalogMeta = sqliteTable("catalog_meta", {
  key: text("key").primaryKey(),
  value: text("value").notNull(),
});

/** Answers from GitHub with their ETag, so a repeated request can be conditional (PLAN.md, module `github`) */
export const httpCache = sqliteTable("http_cache", {
  url: text("url").primaryKey(),
  etag: text("etag"),
  body: text("body").notNull(),
  fetchedAt: integer("fetched_at").notNull(),
});
