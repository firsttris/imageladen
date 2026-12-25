import { existsSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { eq } from "drizzle-orm";
import { type CatalogEntry, type Featured, featuredSchema, snapshotSchema } from "../../shared/catalog.ts";
import type { Db } from "../db/client.ts";
import { catalogMeta } from "../db/schema.ts";
import { DEFAULT_CATALOG_URL, type Download, fetchCatalog, isRemote, readCatalogFile } from "./source.ts";
import { findByRepo, getEntry, loadedVersion, syncCatalog } from "./store.ts";

export { findByRepo, getEntry, searchCatalog } from "./store.ts";

/** What the catalog module needs from its surroundings */
export type CatalogContext = {
  db: Db;
  /** IMAGELADEN_CATALOG or the `catalogUrl` setting: a path or URL */
  location?: string;
  /** The catalog.json embedded in the binary, read when nothing else is loaded */
  snapshot?: string;
  /**
   * The service: what is loaded answers at once, a newer catalog arrives behind it. The command line, whose process
   * ends with its answer, waits for the check instead
   */
  inBackground?: boolean;
  fetcher?: typeof fetch;
  now?: () => Date;
};

const REFRESH_AFTER_MS = 6 * 60 * 60 * 1000;
/** After a failed check with a catalog at hand, the next one comes this much later, not on the next request */
const RETRY_AFTER_MS = 10 * 60 * 1000;

/** A network that drops the packets would otherwise hold whatever waits for the catalog */
const DOWNLOAD_TIMEOUT_MS = 20_000;
/** How long the command line waits for the server's answer when it has a catalog to answer from */
const NEWS_TIMEOUT_MS = 5000;

const meta = (db: Db, key: string) =>
  db.select().from(catalogMeta).where(eq(catalogMeta.key, key)).get()?.value;

const setMeta = (db: Db, key: string, value: string) =>
  db
    .insert(catalogMeta)
    .values({ key, value })
    .onConflictDoUpdate({ target: catalogMeta.key, set: { value } })
    .run();

/** featured.json next to catalog.json, if there is one */
async function loadFeatured(
  location: string,
  { fetcher = fetch, signal }: Download,
): Promise<Featured | undefined> {
  try {
    if (!isRemote(location)) {
      const path = join(dirname(location), "featured.json");
      return existsSync(path) ? featuredSchema.parse(JSON.parse(readFileSync(path, "utf8"))) : undefined;
    }
    const res = await fetcher(new URL("featured.json", location), { signal });
    return res.ok ? featuredSchema.parse(await res.json()) : undefined;
  } catch {
    return undefined;
  }
}

const NONE_FEATURED: Featured = { collections: [] };

/** The snapshot, with the collections it carries beside its catalog (`catalog/snapshot.ts`): it has no neighbours */
function loadSnapshot(db: Db, path: string): void {
  const { catalog, base } = readCatalogFile(path);
  syncCatalog(db, catalog, base);
  const { featured = NONE_FEATURED } = snapshotSchema.parse(JSON.parse(readFileSync(path, "utf8")));
  setMeta(db, "featured", JSON.stringify(featured));
}

/** Downloads (or reads) the catalog and its collections and stores what is new */
async function refresh(ctx: CatalogContext, location: string, timeoutMs: number): Promise<void> {
  const { db, fetcher, now = () => new Date() } = ctx;
  const before = meta(db, "location");
  const checked = (at: number) => {
    setMeta(db, "location", location);
    setMeta(db, "checkedAt", String(at));
  };
  const abort = new AbortController();
  const endAfter = (ms: number) => setTimeout(() => abort.abort(new Error("catalog download timed out")), ms);
  const limit = { timer: endAfter(timeoutMs) };
  // The short wait is for a network that is not there; a slow one gets the time to bring the catalog
  const onAnswer = () => {
    clearTimeout(limit.timer);
    limit.timer = endAfter(DOWNLOAD_TIMEOUT_MS);
  };
  const download = { fetcher, signal: abort.signal };
  try {
    // The ETag of another catalog, or of one no longer in the database, says nothing
    const etag = loadedVersion(db) && meta(db, "source") === location ? meta(db, "etag") : undefined;
    const [loaded, featured] = await Promise.all([
      isRemote(location)
        ? fetchCatalog(location, { ...download, etag, onAnswer })
        : readCatalogFile(location),
      loadFeatured(location, download),
    ]);
    if (loaded) {
      syncCatalog(db, loaded.catalog, loaded.base);
      setMeta(db, "etag", ("etag" in loaded && loaded.etag) || "");
    }
    checked(now().getTime());
    // One that did not arrive leaves the last one, unless that belongs to another catalog
    if (featured || (before !== undefined && before !== location))
      setMeta(db, "featured", JSON.stringify(featured ?? NONE_FEATURED));
  } catch (error) {
    if (loadedVersion(db) !== undefined) checked(now().getTime() - REFRESH_AFTER_MS + RETRY_AFTER_MS);
    throw error;
  } finally {
    clearTimeout(limit.timer);
    // The collections may still be on their way when the catalog has failed: they would keep the process
    abort.abort();
  }
}

/** The check that runs for a database, which every request shares, and who wants to know when it brought news */
type Refreshing = { running?: Promise<void>; listeners: Set<() => void> };
const refreshings = new WeakMap<Db, Refreshing>();

function refreshingOf(db: Db): Refreshing {
  const known = refreshings.get(db) ?? { listeners: new Set() };
  refreshings.set(db, known);
  return known;
}

/** Calls the listener after each check that changed the catalog; returns how to stop that */
export function onNewCatalog(db: Db, listener: () => void): () => void {
  const { listeners } = refreshingOf(db);
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function refreshOnce(ctx: CatalogContext, location: string, timeoutMs: number): Promise<void> {
  const refreshing = refreshingOf(ctx.db);
  const state = () => [loadedVersion(ctx.db), meta(ctx.db, "source"), meta(ctx.db, "featured")].join("\n");
  const run = async () => {
    const before = state();
    await refresh(ctx, location, timeoutMs);
    if (state() !== before) for (const listener of refreshing.listeners) listener();
  };
  refreshing.running ??= run().finally(() => {
    refreshing.running = undefined;
  });
  return refreshing.running;
}

/**
 * Makes sure a catalog is loaded: what the database has, on the first start the embedded snapshot, and the
 * configured one when it is due for a check (every few hours, its ETag keeps that cheap). Returns where the loaded
 * catalog came from.
 */
export async function ensureCatalog(ctx: CatalogContext): Promise<string | undefined> {
  const { db, snapshot, inBackground = false, now = () => new Date() } = ctx;
  const location = ctx.location ?? DEFAULT_CATALOG_URL;
  if (loadedVersion(db) === undefined && snapshot) loadSnapshot(db, snapshot);
  const before = meta(db, "location");
  const checkedAt = Number(meta(db, "checkedAt") ?? 0);
  if (before !== location || now().getTime() - checkedAt > REFRESH_AFTER_MS) {
    const usable = loadedVersion(db) !== undefined;
    const waits = !inBackground || !usable || (before !== undefined && before !== location);
    const refreshing = refreshOnce(
      ctx,
      location,
      waits && usable && isRemote(location) ? NEWS_TIMEOUT_MS : DOWNLOAD_TIMEOUT_MS,
    ).catch((error) => {
      if (!usable) throw error;
    });
    if (waits) await refreshing;
  }
  return meta(db, "source");
}

export function featured(db: Db): Featured {
  const value = meta(db, "featured");
  return value ? featuredSchema.parse(JSON.parse(value)) : NONE_FEATURED;
}

export const catalogSource = (db: Db): string | undefined => meta(db, "source");

/** An app named by catalog id or `owner/repo`: the catalog entry when there is one, else just the repository */
export type AppRef = { repo: string; defaultBranch: string; readmePath: string | null; entry?: CatalogEntry };

const REPO = /^([A-Za-z0-9_.-]+)\/([A-Za-z0-9_.-]+)$/;

/**
 * Looks an app up by id, then by repository. A repository outside the catalog still works: raw.githubusercontent.com
 * resolves `HEAD` to its default branch, so its README needs no API request.
 */
export function lookupApp(db: Db, ref: string): AppRef | undefined {
  const entry = getEntry(db, ref) ?? (REPO.test(ref) ? findByRepo(db, ref) : undefined);
  if (entry)
    return { repo: entry.repo, defaultBranch: entry.defaultBranch, readmePath: entry.readmePath, entry };
  return REPO.test(ref) ? { repo: ref, defaultBranch: "HEAD", readmePath: null } : undefined;
}
