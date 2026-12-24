import { Hono } from "hono";
import { appListOf } from "../../server/transfer/list.ts";
import type { InstalledApp } from "../../shared/installed.ts";
import { demoApps } from "./apps.ts";
import { type DemoDeps, notInDemo } from "./deps.ts";
import { choose, versionFrom } from "./releases.ts";
import { installedApp } from "./store.ts";

/**
 * Installing and removing in the demo. An install downloads the real AppImage to the visitor's downloads and
 * records the app in the browser, so the rest of the interface (Installed, versions, update modes) can be tried.
 */
export const installedRoutes = (deps: DemoDeps) => {
  const { now, find, save, run, busy, notInstalled } = demoApps(deps);
  return (
    new Hono()
      .get("/installed", (c) => c.json(deps.store.read().installed, 200))
      .get("/app-list", (c) => c.json(appListOf(deps.store.read().installed), 200))
      // A browser stops a page that starts many downloads at once
      .post("/app-list", (c) => c.json(notInDemo, 409))
      .post("/installed", async (c) => {
        const request = (await c.req.json()) as { app: string; version?: string; asset?: string };
        const entry = (await deps.catalog()).entries.find((item) => item.id === request.app);
        if (!entry) return c.json(notInDemo, 409);
        const chosen = await choose(deps, entry.repo, {
          pattern: entry.assetPattern,
          version: request.version,
          asset: request.asset,
        });
        if (!chosen.ok) return c.json(chosen.body, chosen.status);
        const { defaultMode } = deps.store.read().settings;
        const app = { id: entry.id, name: entry.name, repo: entry.repo, source: "catalog" as const };
        if (!run(entry.id, chosen, () => installedApp(app, versionFrom(chosen), defaultMode, now())))
          return c.json(busy(entry.id), 409);
        return c.json(
          { app: entry.id, version: chosen.tag, asset: chosen.asset.name, size: chosen.asset.size },
          202,
        );
      })
      .delete("/installed/:id", (c) => {
        const app = find(c.req.param("id"));
        if (!app) return c.json(notInstalled(c.req.param("id")), 404);
        deps.store.write((state) => ({
          ...state,
          installed: state.installed.filter((item) => item.id !== app.id),
        }));
        return c.json(app, 200);
      })
      .put("/installed/:id/sandbox", (c) => c.json(notInDemo, 409))
      .post("/installed/:id/open", (c) => c.json(notInDemo, 409))
      .patch("/installed/:id", async (c) => {
        const app = find(c.req.param("id"));
        if (!app) return c.json(notInstalled(c.req.param("id")), 404);
        const { mode } = (await c.req.json()) as { mode: InstalledApp["mode"] };
        return c.json(save({ ...app, mode }).installed[0], 200);
      })
      .get("/jobs", (c) => c.json(deps.jobs.current(), 200))
      .delete("/jobs/:app", (c) =>
        deps.jobs.cancel(c.req.param("app"))
          ? c.json({ cancelled: true }, 200)
          : c.json({ code: "not_found" }, 404),
      )
  );
};
