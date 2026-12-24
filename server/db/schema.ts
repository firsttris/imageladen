import { index, integer, primaryKey, sqliteTable, text } from "drizzle-orm/sqlite-core";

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
    created: text("created"),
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

/** Apps Imageladen manages (PLAN.md, module `registry`); `activeVersion` is the one the start menu entry runs */
export const installedApps = sqliteTable("installed_apps", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  repo: text("repo").notNull(),
  /** `catalog`, `github` (added by link) or `local` (adopted without a repository) */
  source: text("source").notNull(),
  activeVersion: text("active_version").notNull(),
  /** Update mode: `auto`, `notify` or `manual` (step 4) */
  mode: text("mode").notNull().default("auto"),
  desktopFile: text("desktop_file").notNull(),
  /** Icon files written for the start menu entry, as JSON array */
  iconFiles: text("icon_files").notNull().default("[]"),
  installedAt: integer("installed_at").notNull(),
  updatedAt: integer("updated_at").notNull(),
  /** The newest version the last update check found, and when it ran (step 4) */
  latestVersion: text("latest_version"),
  checkedAt: integer("checked_at"),
  /**
   * The file chosen when a release had several for this machine, with the version taken out
   * (`variantOf` in `server/assets`); it settles the same choice in later releases
   */
  assetChoice: text("asset_choice"),
  /** Started without access to the user's files (`server/installer/sandbox`) */
  sandbox: integer("sandbox", { mode: "boolean" }).notNull().default(false),
});

/** The versions of an app on disk; the active one and the previous stay, pinned ones always */
export const installedVersions = sqliteTable(
  "installed_versions",
  {
    appId: text("app_id")
      .notNull()
      .references(() => installedApps.id, { onDelete: "cascade" }),
    version: text("version").notNull(),
    file: text("file").notNull(),
    asset: text("asset").notNull(),
    size: integer("size").notNull(),
    /** `sha256:<hex>` of the file as downloaded */
    digest: text("digest").notNull(),
    pinned: integer("pinned", { mode: "boolean" }).notNull().default(false),
    installedAt: integer("installed_at").notNull(),
    /** When the version last became the active one; the newest of the others is the previous version */
    activatedAt: integer("activated_at").notNull().default(0),
  },
  (table) => [primaryKey({ columns: [table.appId, table.version] })],
);
