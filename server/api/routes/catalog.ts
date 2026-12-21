import { zValidator } from "@hono/zod-validator";
import { Hono } from "hono";
import { searchQuerySchema } from "../../../shared/catalog.ts";
import type { ApiError } from "../../../shared/errors.ts";
import { catalogSource, ensureCatalog, featured, getEntry, searchCatalog } from "../../catalog/index.ts";
import { resolveAssets } from "../../catalog/source.ts";
import { categoryCounts } from "../../catalog/store.ts";
import { appOfTheWeek } from "../../catalog/week.ts";
import type { Context } from "../../context.ts";

/** Prefix under which the service serves icons of a local catalog (see catalogFiles) */
export const CATALOG_FILES = "/catalog-files/";

const invalid = (issues: unknown) =>
  ({ code: "invalid_input", params: { issues: JSON.stringify(issues) } }) as ApiError;

export const catalogRoutes = (ctx: Context) => {
  const ready = async () => {
    try {
      return (await ensureCatalog(ctx.catalog)) ?? catalogSource(ctx.db);
    } catch {
      return undefined;
    }
  };
  const resolve = (source: string | undefined) => (entry: Parameters<typeof resolveAssets>[0]) =>
    resolveAssets(entry, source ?? "file:///", CATALOG_FILES);
  const unavailable = { code: "catalog_unavailable" } satisfies ApiError;

  return new Hono()
    .get(
      "/catalog",
      zValidator("query", searchQuerySchema, (result, c) => {
        if (!result.success) return c.json(invalid(result.error.issues), 400);
      }),
      async (c) => {
        const source = await ready();
        if (source === undefined) return c.json(unavailable, 503);
        const result = searchCatalog(ctx.db, c.req.valid("query"));
        return c.json({ total: result.total, entries: result.entries.map(resolve(source)) }, 200);
      },
    )
    .get("/categories", async (c) => {
      if ((await ready()) === undefined) return c.json(unavailable, 503);
      return c.json(categoryCounts(ctx.db), 200);
    })
    .get("/featured", async (c) => {
      const source = await ready();
      if (source === undefined) return c.json(unavailable, 503);
      const data = featured(ctx.db);
      const week = appOfTheWeek(ctx.db, new Date());
      const apps = [...new Set([week?.id, ...data.collections.flatMap((collection) => collection.apps)])]
        .flatMap((id) => (id ? (getEntry(ctx.db, id) ?? []) : []))
        .map(resolve(source));
      return c.json({ ...data, ...(week ? { appOfTheWeek: { id: week.id } } : {}), apps }, 200);
    })
    .get("/apps/:id", async (c) => {
      const source = await ready();
      if (source === undefined) return c.json(unavailable, 503);
      const entry = getEntry(ctx.db, c.req.param("id"));
      if (!entry) return c.json({ code: "not_found" } satisfies ApiError, 404);
      return c.json(resolve(source)(entry), 200);
    });
};
