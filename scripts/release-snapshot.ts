/**
 * Downloads the published catalog for the release's binary to embed (PLAN.md, "First start and system
 * integration": the first start shows the catalog without network), with its
 * icons as absolute addresses (catalog/snapshot.ts) and its collections. Writes .cache/snapshot/catalog.json, which `bun run appimage` passes to
 * scripts/binary-entry.ts.
 *
 *   bun scripts/release-snapshot.ts [--url <catalog.json>] [--optional]
 *
 * --optional: when the catalog cannot be downloaded (no network, as in some development sessions), the build
 * goes on without a snapshot. CI requires it for a tag (ci.yml), so no release ships without one.
 */
import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import { parseArgs } from "node:util";
import { absoluteCatalog } from "../catalog/snapshot.ts";
import { DEFAULT_CATALOG_URL } from "../server/catalog/source.ts";
import { catalogSchema, featuredSchema } from "../shared/catalog.ts";

const SNAPSHOT = ".cache/snapshot/catalog.json";

const { values } = parseArgs({
  options: { url: { type: "string" }, optional: { type: "boolean", default: false } },
});
const url = values.url ?? DEFAULT_CATALOG_URL;

// A snapshot of an earlier run is never reused: it is this run's catalog or none
rmSync(SNAPSHOT, { force: true });

async function fetchJson(from: string): Promise<unknown> {
  const res = await fetch(from, { signal: AbortSignal.timeout(60_000) });
  if (!res.ok) throw new Error(`${from}: HTTP ${res.status}`);
  return res.json();
}

/** The catalog with its collections in the same file, as the binary embeds one */
async function download(from: string) {
  const [catalog, featured] = await Promise.all([
    fetchJson(from),
    fetchJson(new URL("featured.json", from).href),
  ]);
  return {
    ...absoluteCatalog(catalogSchema.parse(catalog), from),
    featured: featuredSchema.parse(featured),
  };
}

try {
  if (!url) throw new Error("no catalog address");
  const catalog = await download(url);
  mkdirSync(dirname(SNAPSHOT), { recursive: true });
  writeFileSync(SNAPSHOT, JSON.stringify(catalog));
  console.error(`${SNAPSHOT}: ${catalog.entries.length} apps from ${url} (${catalog.generatedAt})`);
} catch (error) {
  const reason = `the catalog for the snapshot could not be downloaded from ${url}: ${(error as Error).message}`;
  if (!values.optional) throw new Error(reason);
  console.error(`${reason}; building without a snapshot`);
}
