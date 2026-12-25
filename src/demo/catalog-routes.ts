import { Hono } from "hono";
import { githubError } from "../../server/api/routes/github-error.ts";
import { downloadInfo } from "../../server/assets/index.ts";
import { fetchReadme } from "../../server/github/readme.ts";
import { fetchReleases } from "../../server/github/releases.ts";
import { type CatalogEntry, searchQuerySchema } from "../../shared/catalog.ts";
import { chooseWeekApp, isoWeek, isWeekCandidate, WEEK_RULES, weekSince } from "../../shared/week.ts";
import type { DemoDeps } from "./deps.ts";
import { ARCH } from "./releases.ts";
import { categoryCounts, searchEntries } from "./search.ts";

/** The app of the week by the service's rule (server/catalog/week.ts), over the entries in memory */
function weekApp(entries: CatalogEntry[], day: Date): CatalogEntry | undefined {
  const { week, monday } = isoWeek(day);
  const since = weekSince(monday);
  const mostStarred = () =>
    entries
      .toSorted((a, b) => b.stars - a.stars || a.id.localeCompare(b.id))
      .slice(0, WEEK_RULES.fallbackTop);
  return chooseWeekApp(
    entries.filter((entry) => isWeekCandidate(entry, since)),
    mostStarred,
    week,
  );
}

const unavailable = { code: "catalog_unavailable" } as const;
const notFound = { code: "not_found" } as const;

/** Catalog, featured apps, README and releases, as the service answers them (server/api/routes/catalog.ts) */
export const catalogRoutes = (deps: DemoDeps) => {
  const entries = () =>
    deps.catalog().then(
      (catalog) => catalog,
      () => undefined,
    );
  const repoOf = async (id: string) => {
    const entry = (await entries())?.entries.find((item) => item.id === id);
    const installed = deps.store.read().installed.find((app) => app.id === id);
    return (
      entry ?? (installed ? { repo: installed.repo, defaultBranch: "HEAD", readmePath: null } : undefined)
    );
  };
  return new Hono()
    .get("/catalog", async (c) => {
      const catalog = await entries();
      if (!catalog) return c.json(unavailable, 503);
      const query = searchQuerySchema.safeParse(c.req.query());
      if (!query.success) return c.json({ code: "invalid_input" }, 400);
      return c.json(searchEntries(catalog.entries, query.data, deps.now().toISOString().slice(0, 10)), 200);
    })
    .get("/categories", async (c) => {
      const catalog = await entries();
      return catalog ? c.json(categoryCounts(catalog.entries), 200) : c.json(unavailable, 503);
    })
    .get("/featured", async (c) => {
      const catalog = await entries();
      if (!catalog) return c.json(unavailable, 503);
      const week = weekApp(catalog.entries, deps.now());
      const ids = new Set([
        week?.id,
        ...catalog.featured.collections.flatMap((collection) => collection.apps),
      ]);
      const apps = catalog.entries.filter((entry) => ids.has(entry.id));
      return c.json({ ...catalog.featured, ...(week ? { appOfTheWeek: { id: week.id } } : {}), apps }, 200);
    })
    .get("/apps/:id", async (c) => {
      const catalog = await entries();
      if (!catalog) return c.json(unavailable, 503);
      const entry = catalog.entries.find((item) => item.id === c.req.param("id"));
      return entry ? c.json(entry, 200) : c.json(notFound, 404);
    })
    .get("/apps/:id/readme", async (c) => {
      const source = await repoOf(c.req.param("id"));
      if (!source) return c.json(notFound, 404);
      const result = await fetchReadme(deps.github, source);
      if (result.ok) return c.json(result.value, 200);
      const { body, status } = githubError(result);
      return c.json(body, status);
    })
    .get("/apps/:id/releases", async (c) => {
      const source = await repoOf(c.req.param("id"));
      if (!source) return c.json(notFound, 404);
      const result = await fetchReleases(deps.github, source.repo);
      if (result.ok) return c.json(await result.value.shown(), 200);
      const { body, status } = githubError(result);
      return c.json(body, status);
    })
    .get("/apps/:id/download", async (c) => {
      const source = await repoOf(c.req.param("id"));
      if (!source) return c.json(notFound, 404);
      const result = await fetchReleases(deps.github, source.repo);
      if (!result.ok) {
        const { body, status } = githubError(result);
        return c.json(body, status);
      }
      if (result.value.source === "feed") return c.json({ code: "rate_limited" } as const, 429);
      const pattern = "assetPattern" in source ? source.assetPattern : undefined;
      const info = downloadInfo(result.value.releases, { arch: ARCH, pattern });
      return info ? c.json(info, 200) : c.json({ code: "no_release" } as const, 404);
    });
};
