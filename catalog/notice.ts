import type { CatalogSource } from "../shared/catalog.ts";

/**
 * The catalog's license and credits (PLAN.md, "Open decisions", settled 2026-12-20): the catalog is derived
 * from AM and Portable Linux Apps (both GPL-3.0) and AppImageHub (MIT), so it is published under GPL-3.0-only
 * like Imageladen, with the sources named and the MIT notice of AppImageHub kept. Its source code is the build
 * in catalog/ of the Imageladen repository together with the source commits recorded in catalog.json.
 */
export const CATALOG_LICENSE = "GPL-3.0-only";

const REPOSITORY = "https://github.com/firsttris/imageladen";

/** The NOTICE next to catalog.json: what it is, its license, every source with its own license text */
export function catalogNotice(sources: CatalogSource[], licenseTexts: Record<string, string>): string {
  const credits = sources.map(
    (source) =>
      `- ${source.title} (${source.url}), ${source.license}: ${source.use}` +
      (source.commit ? `, at commit ${source.commit}` : ""),
  );
  const texts = sources.flatMap((source) => {
    const text = licenseTexts[source.title]?.trim();
    // The GPL's own text is the LICENSE next to this file; the others are kept as their notices require
    return text && !source.license.startsWith("GPL") ? [`License of ${source.title}:\n\n${text}`] : [];
  });
  return [
    "Imageladen catalog (catalog.json, featured.json, icons/)",
    `Built by ${REPOSITORY} (catalog/), licensed under ${CATALOG_LICENSE}; see LICENSE.`,
    "",
    "It is derived from these sources:",
    ...credits,
    "",
    "App names, descriptions, screenshots and logos belong to their projects and are used to point to them.",
    "Imageladen is not affiliated with these projects or with the apps listed.",
    ...texts.flatMap((text) => ["", "---", "", text]),
    "",
  ].join("\n");
}
