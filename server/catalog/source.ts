import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { type Catalog, type CatalogEntry, catalogSchema } from "../../shared/catalog.ts";

/**
 * Where the catalog comes from: a URL (downloaded with ETag and kept in the data folder) or a local file.
 * IMAGELADEN_CATALOG overrides the published catalog, which pages.yml puts next to the docs on GitHub Pages
 * every night (PLAN.md, "Open decisions", settled 2026-12-20).
 */
export const DEFAULT_CATALOG_URL: string | undefined =
  "https://firsttris.github.io/imageladen/catalog/catalog.json";

export type Loaded = { catalog: Catalog; base: string };

/** A path or URL as a URL, so relative icons resolve against it */
export const toLocation = (pathOrUrl: string): URL =>
  /^https?:\/\//.test(pathOrUrl) ? new URL(pathOrUrl) : pathToFileURL(resolve(pathOrUrl));

export function readCatalogFile(path: string): Loaded {
  return {
    catalog: catalogSchema.parse(JSON.parse(readFileSync(path, "utf8"))),
    base: toLocation(path).href,
  };
}

type Cached = { etag?: string; url: string };

const DOWNLOAD_TIMEOUT_MS = 20_000;

/**
 * Downloads the catalog when it changed (ETag); without network the copy from the last download is used.
 * `cacheDir` keeps catalog.json and its ETag.
 */
export async function fetchCatalog(
  url: string,
  cacheDir: string,
  fetcher: typeof fetch = fetch,
): Promise<Loaded> {
  const file = join(cacheDir, "catalog.json");
  const metaFile = join(cacheDir, "catalog.meta.json");
  const meta: Cached | undefined = existsSync(metaFile)
    ? JSON.parse(readFileSync(metaFile, "utf8"))
    : undefined;
  const cached = meta?.url === url && existsSync(file);
  // A network that drops the packets would otherwise hold every request that waits for the catalog
  const abort = new AbortController();
  const timer = setTimeout(() => abort.abort(new Error("catalog download timed out")), DOWNLOAD_TIMEOUT_MS);
  try {
    const res = await fetcher(url, {
      headers: cached && meta?.etag ? { "if-none-match": meta.etag } : {},
      signal: abort.signal,
    });
    if (res.status === 304 && cached) return { ...readCatalogFile(file), base: url };
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const text = await res.text();
    const catalog = catalogSchema.parse(JSON.parse(text));
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, text);
    writeFileSync(
      metaFile,
      JSON.stringify({ url, etag: res.headers.get("etag") ?? undefined } satisfies Cached),
    );
    return { catalog, base: url };
  } catch (error) {
    if (cached) return { ...readCatalogFile(file), base: url };
    throw error;
  } finally {
    clearTimeout(timer);
  }
}

export const loadCatalog = (location: string, cacheDir: string, fetcher?: typeof fetch): Promise<Loaded> =>
  /^https?:\/\//.test(location)
    ? fetchCatalog(location, cacheDir, fetcher)
    : Promise.resolve(readCatalogFile(location));

/**
 * Icons and screenshots may be relative to the catalog. Against a remote catalog they become absolute URLs;
 * against a local one they become `localPrefix` + path, served by the service from the catalog's folder
 * (without a prefix, file URLs, for the command line).
 */
export function resolveAssets(entry: CatalogEntry, base: string, localPrefix?: string): CatalogEntry {
  const resolveOne = (path: string) => {
    if (/^https?:\/\//.test(path)) return path;
    return base.startsWith("file:") && localPrefix !== undefined
      ? `${localPrefix}${path}`
      : new URL(path, base).href;
  };
  return {
    ...entry,
    icon: resolveOne(entry.icon),
    ...(entry.screenshot ? { screenshot: resolveOne(entry.screenshot) } : {}),
  };
}
