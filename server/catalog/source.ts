import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { type Catalog, catalogSchema } from "../../shared/catalog.ts";

/**
 * Where the catalog comes from: a URL (downloaded with ETag into the database) or a local file.
 * IMAGELADEN_CATALOG overrides the published catalog, which pages.yml puts next to the docs on GitHub Pages
 * every night (PLAN.md, "Open decisions", settled 2026-12-20).
 */
export const DEFAULT_CATALOG_URL = "https://firsttris.github.io/imageladen/catalog/catalog.json";

export type Loaded = { catalog: Catalog; base: string };

/** A path or URL as a URL, so relative icons resolve against it */
export const toLocation = (pathOrUrl: string): URL =>
  isRemote(pathOrUrl) ? new URL(pathOrUrl) : pathToFileURL(resolve(pathOrUrl));

export function readCatalogFile(path: string): Loaded {
  return {
    catalog: catalogSchema.parse(JSON.parse(readFileSync(path, "utf8"))),
    base: toLocation(path).href,
  };
}

export type Download = {
  /** The ETag of the catalog that is loaded already; the answer to it is `undefined` when that has not changed */
  etag?: string;
  signal?: AbortSignal;
  /** The server has answered and the catalog is on its way */
  onAnswer?: () => void;
  fetcher?: typeof fetch;
};

export type Downloaded = Loaded & { etag?: string };

/** Downloads the catalog; undefined when it is still the one with this ETag */
export async function fetchCatalog(
  url: string,
  { etag, signal, onAnswer, fetcher = fetch }: Download = {},
): Promise<Downloaded | undefined> {
  const res = await fetcher(url, { headers: etag ? { "if-none-match": etag } : {}, signal });
  onAnswer?.();
  if (res.status === 304 && etag) return undefined;
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return {
    catalog: catalogSchema.parse(await res.json()),
    base: url,
    etag: res.headers.get("etag") ?? undefined,
  };
}

export const isRemote = (location: string): boolean => /^https?:\/\//.test(location);
