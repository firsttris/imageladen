#!/usr/bin/env bun
/**
 * The catalog build (PLAN.md, "Part 1: Catalog build"):
 *
 *   bun catalog/build.ts [--out catalog/out] [--limit n] [--offline] [--no-icons] [--budget-minutes 35]
 *
 * Fetches the sources, matches AM against AppImageHub, adds the repository data from GitHub (GITHUB_TOKEN,
 * cached in catalog/.cache/github.json), and writes catalog.json, featured.json and icons/ to the output
 * folder. --offline skips GitHub and keeps every entry with empty repository facts, for local runs.
 */
import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { parseArgs } from "node:util";
import { type Catalog, catalogSchema, featuredSchema } from "../shared/catalog.ts";
import { parseAmList, repoFromScript } from "./am.ts";
import { type Candidate, featuredOfWeek, filterFeatured, nameVariants, toEntry } from "./entries.ts";
import { type HubApp, parseHubEntry } from "./hub.ts";
import { resizeIcons } from "./icons.ts";
import { CATALOG_LICENSE, catalogNotice } from "./notice.ts";
import { overridesSchema } from "./overrides.ts";
import { loadCache, refreshCache, saveCache } from "./repo-cache.ts";
import { fetchSource, SOURCES, type SourceName, sourceCommit } from "./sources.ts";

const { values } = parseArgs({
  options: {
    out: { type: "string", default: "catalog/out" },
    cache: { type: "string", default: "catalog/.cache" },
    limit: { type: "string" },
    offline: { type: "boolean", default: false },
    "no-icons": { type: "boolean", default: false },
    "budget-minutes": { type: "string", default: "35" },
  },
});

const log = (line: string) => console.error(line);
const here = import.meta.dir;
const sources = join(values.cache, "sources");

const am = fetchSource("am", sources);
const hub = fetchSource("hub", sources);
const icons = values["no-icons"] ? undefined : fetchSource("icons", sources);
log("sources fetched");

const amApps = parseAmList(readFileSync(join(am, "programs/x86_64-appimages"), "utf8"));
const overrides = overridesSchema.parse(JSON.parse(readFileSync(join(here, "overrides.json"), "utf8"))).apps;
const scriptOf = (id: string) => join(am, "programs/x86_64", id);
const withRepo = amApps.flatMap((app) => {
  const repo =
    overrides[app.id]?.repo ??
    (existsSync(scriptOf(app.id)) ? repoFromScript(readFileSync(scriptOf(app.id), "utf8")) : undefined);
  return repo ? [{ ...app, repo }] : [];
});
const limited = values.limit ? withRepo.slice(0, Number(values.limit)) : withRepo;
log(`AM: ${amApps.length} apps, ${withRepo.length} with a GitHub repository, building ${limited.length}`);

const hubApps = readdirSync(join(hub, "apps"))
  .filter((file) => file.endsWith(".md"))
  .flatMap((file) => parseHubEntry(readFileSync(join(hub, "apps", file), "utf8")) ?? []);
const hubByRepo = new Map(
  hubApps.filter((app) => app.repo).map((app) => [app.repo?.toLowerCase(), app] as [string, HubApp]),
);

const cachePath = join(values.cache, "github.json");
const token = process.env.GITHUB_TOKEN;
const repoCache = await (async () => {
  const cache = loadCache(cachePath);
  if (values.offline) return cache;
  if (!token) throw new Error("GITHUB_TOKEN is not set (or use --offline)");
  const { cache: next } = await refreshCache(
    cache,
    limited.map((app) => app.repo),
    {
      token,
      log,
      budgetMs: Number(values["budget-minutes"]) * 60 * 1000,
      checkpoint: (progress) => saveCache(cachePath, progress),
    },
  );
  saveCache(cachePath, next);
  return next;
})();

const iconIds = new Set(
  icons ? readdirSync(join(icons, "icons")).map((file) => file.replace(/\.png$/, "")) : [],
);
const candidates: Candidate[] = limited.map((app) => ({
  ...app,
  hub: hubByRepo.get(app.repo.toLowerCase()),
  info: repoCache[app.repo.toLowerCase()]?.info,
  hasAmIcon: iconIds.has(app.id),
}));
const results = candidates.map((candidate) => toEntry(candidate, overrides[candidate.id], values.offline));
const entries = nameVariants(results.flatMap((result) => ("dropped" in result ? [] : [result])));
const dropped = Map.groupBy(
  results.flatMap((result) => ("dropped" in result ? [result.dropped] : [])),
  (reason) => reason,
);

mkdirSync(values.out, { recursive: true });
const written = icons
  ? new Set(
      await resizeIcons(
        entries.filter((entry) => entry.icon.startsWith("icons/")).map((entry) => entry.id),
        join(icons, "icons"),
        join(values.out, "icons"),
      ),
    )
  : undefined;
// An icon that could not be resized falls back to the GitHub avatar of the owner
const final = entries.map((entry) =>
  written && entry.icon.startsWith("icons/") && !written.has(entry.id)
    ? { ...entry, icon: `https://github.com/${entry.repo.split("/")[0]}.png` }
    : entry,
);

const fetched = { am, hub, ...(icons ? { icons } : {}) } as Partial<Record<SourceName, string>>;
const used = (Object.keys(SOURCES) as SourceName[]).flatMap((name) => {
  const dir = fetched[name];
  if (!dir) return [];
  const { title, url, license, use } = SOURCES[name];
  return [{ name, dir, source: { title, url, license, use, commit: sourceCommit(dir) } }];
});
const catalog: Catalog = catalogSchema.parse({
  version: 1,
  generatedAt: new Date().toISOString(),
  license: CATALOG_LICENSE,
  sources: used.map((item) => item.source),
  entries: final,
});
writeFileSync(join(values.out, "catalog.json"), JSON.stringify(catalog));
// The GPL text from AM's own LICENSE, and the credits with the other sources' license texts
copyFileSync(join(am, "LICENSE"), join(values.out, "LICENSE"));
writeFileSync(
  join(values.out, "NOTICE"),
  catalogNotice(
    used.map((item) => item.source),
    Object.fromEntries(
      used.map((item) => [item.source.title, readFileSync(join(item.dir, "LICENSE"), "utf8")]),
    ),
  ),
);
const collections = featuredSchema.parse(JSON.parse(readFileSync(join(here, "featured.json"), "utf8")));
const ids = new Set(final.map((entry) => entry.id));
const featured = featuredOfWeek(filterFeatured(collections, ids), new Date());
writeFileSync(join(values.out, "featured.json"), JSON.stringify(featured, null, 2));

const stats = {
  amApps: amApps.length,
  withRepo: withRepo.length,
  built: limited.length,
  entries: final.length,
  matchedHub: candidates.filter((candidate) => candidate.hub).length,
  dropped: Object.fromEntries([...dropped].map(([reason, list]) => [reason, list.length])),
  byCategory: Object.fromEntries(
    [...Map.groupBy(final, (entry) => entry.category)].map(([category, list]) => [category, list.length]),
  ),
  // Apps of the collections that are not in the catalog (any more): replace them in featured.json
  missingInCollections: collections.collections.flatMap((one) => one.apps).filter((id) => !ids.has(id)),
  iconsResized: written?.size ?? 0,
  withScreenshot: final.filter((entry) => entry.screenshot).length,
  archived: final.filter((entry) => entry.archived).length,
};
writeFileSync(join(values.out, "stats.json"), JSON.stringify(stats, null, 2));
console.log(JSON.stringify(stats, null, 2));
