import type { Catalog } from "../shared/catalog.ts";

/**
 * The catalog as it is embedded in a release (PLAN.md, "First start and system integration"): the published
 * catalog with its icons and screenshots as absolute addresses. Relative ones would resolve against the
 * embedded file inside the binary, where the icons are not.
 */
export function absoluteCatalog(catalog: Catalog, base: string): Catalog {
  const absolute = (path: string) => new URL(path, base).href;
  return {
    ...catalog,
    entries: catalog.entries.map((entry) => ({
      ...entry,
      icon: absolute(entry.icon),
      ...(entry.screenshot ? { screenshot: absolute(entry.screenshot) } : {}),
    })),
  };
}

/** Paths a snapshot still has relative to its own file: what absoluteCatalog would have changed */
export const relativePaths = (catalog: Catalog): string[] =>
  catalog.entries.flatMap((entry) =>
    [entry.icon, entry.screenshot ?? ""].filter((path) => path !== "" && !/^https?:\/\//.test(path)),
  );
