import {
  type CatalogEntry,
  catalogSchema,
  type Featured,
  featuredSchema,
  resolveAssets,
} from "../../shared/catalog.ts";

/** The published catalog next to the demo (`catalog/` on GitHub Pages), with icons as absolute URLs */
export type DemoCatalog = { entries: CatalogEntry[]; featured: Featured };

const noFeatured: Featured = { collections: [] };

export async function loadCatalog(base: string, fetcher: typeof fetch): Promise<DemoCatalog> {
  const catalogUrl = new URL("catalog.json", base).href;
  const [catalog, featured] = await Promise.all([
    fetcher(catalogUrl).then(async (res) => catalogSchema.parse(await res.json())),
    fetcher(new URL("featured.json", base).href)
      .then(async (res) => featuredSchema.safeParse(await res.json()).data ?? noFeatured)
      .catch(() => noFeatured),
  ]);
  return { entries: catalog.entries.map((entry) => resolveAssets(entry, catalogUrl)), featured };
}
