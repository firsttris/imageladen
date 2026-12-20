import { existsSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { eq } from "drizzle-orm";
import { type Featured, featuredSchema } from "../../shared/catalog.ts";
import type { Db } from "../db/client.ts";
import { catalogMeta } from "../db/schema.ts";
import { DEFAULT_CATALOG_URL, type Loaded, loadCatalog, readCatalogFile } from "./source.ts";
import { loadedVersion, syncCatalog } from "./store.ts";

export { findByRepo, getEntry, searchCatalog } from "./store.ts";

/** What the catalog module needs from its surroundings */
export type CatalogContext = {
  db: Db;
  /** Folder for the downloaded catalog */
  cacheDir: string;
  /** IMAGELADEN_CATALOG or the `catalogUrl` setting: a path or URL */
  location?: string;
  /** The catalog.json embedded in the binary, read when nothing else is reachable */
  snapshot?: string;
  fetcher?: typeof fetch;
  now?: () => Date;
};

const REFRESH_AFTER_MS = 6 * 60 * 60 * 1000;

const meta = (db: Db, key: string) =>
  db.select().from(catalogMeta).where(eq(catalogMeta.key, key)).get()?.value;

const setMeta = (db: Db, key: string, value: string) =>
  db
    .insert(catalogMeta)
    .values({ key, value })
    .onConflictDoUpdate({ target: catalogMeta.key, set: { value } })
    .run();

/** featured.json next to catalog.json, if there is one */
async function loadFeatured({ base }: Loaded, fetcher: typeof fetch): Promise<Featured | undefined> {
  try {
    if (base.startsWith("file:")) {
      const path = join(dirname(fileURLToPath(base)), "featured.json");
      return existsSync(path) ? featuredSchema.parse(JSON.parse(readFileSync(path, "utf8"))) : undefined;
    }
    const res = await fetcher(new URL("featured.json", base));
    return res.ok ? featuredSchema.parse(await res.json()) : undefined;
  } catch {
    return undefined;
  }
}

/**
 * Makes sure a catalog is loaded: the configured one when it is due for a check (every few hours, ETag keeps it
 * cheap), else what is loaded already, else the embedded snapshot. Returns where the loaded catalog came from.
 */
export async function ensureCatalog(ctx: CatalogContext): Promise<string | undefined> {
  const { db, now = () => new Date(), fetcher = fetch } = ctx;
  const location = ctx.location ?? DEFAULT_CATALOG_URL;
  const checkedAt = Number(meta(db, "checkedAt") ?? 0);
  const due =
    location !== undefined &&
    (meta(db, "location") !== location || now().getTime() - checkedAt > REFRESH_AFTER_MS);
  if (due && location) {
    try {
      const loaded = await loadCatalog(location, ctx.cacheDir, fetcher);
      syncCatalog(db, loaded.catalog, loaded.base);
      setMeta(db, "location", location);
      setMeta(db, "checkedAt", String(now().getTime()));
      const featured = await loadFeatured(loaded, fetcher);
      setMeta(db, "featured", JSON.stringify(featured ?? { collections: [] }));
      return loaded.base;
    } catch (error) {
      if (loadedVersion(db) === undefined && !ctx.snapshot) throw error;
    }
  }
  if (loadedVersion(db) === undefined && ctx.snapshot) {
    const loaded = readCatalogFile(ctx.snapshot);
    syncCatalog(db, loaded.catalog, loaded.base);
  }
  return meta(db, "source");
}

export function featured(db: Db): Featured {
  const value = meta(db, "featured");
  return value ? featuredSchema.parse(JSON.parse(value)) : { collections: [] };
}

export const catalogSource = (db: Db): string | undefined => meta(db, "source");
