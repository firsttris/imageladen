import { Hono } from "hono";
import { sameTag } from "../../server/assets/index.ts";
import { diskUse, oldVersions, pendingUpdate, pinnedVersion } from "../../shared/installed.ts";
import { demoApps } from "./apps.ts";
import type { DemoDeps } from "./deps.ts";
import { check, choose, optionsFor, versionFrom } from "./releases.ts";
import { activate, versionOf } from "./store.ts";

/** Updates, the update check and switching versions in the demo (server/api/routes/updates.ts) */
export const versionsRoutes = (deps: DemoDeps) => {
  const { now, find, save, run, busy, notInstalled } = demoApps(deps);
  return new Hono()
    .post("/installed/:id/update", async (c) => {
      const id = c.req.param("id");
      const app = find(id);
      if (!app) return c.json(notInstalled(id), 404);
      // As the service: a pinned app stays where it is (server/updater, planUpdate)
      const pinned = pinnedVersion(app);
      if (pinned) return c.json({ code: "pinned", params: { app: id, version: pinned } }, 409);
      const { asset } = (await c.req.json().catch(() => ({}))) as { asset?: string };
      const chosen = await choose(deps, app.repo, { ...(await optionsFor(deps, app)), asset });
      if (!chosen.ok) return c.json(chosen.body, chosen.status);
      if (sameTag(chosen.tag, app.activeVersion)) return c.json({ app: id, version: null }, 200);
      const record = () =>
        activate(find(id) ?? app, versionOf(id, versionFrom(chosen), now()), undefined, now());
      if (!run(id, chosen, record)) return c.json(busy(id), 409);
      return c.json({ app: id, version: chosen.tag }, 202);
    })
    .post("/installed/:id/version", async (c) => {
      const id = c.req.param("id");
      const app = find(id);
      if (!app) return c.json(notInstalled(id), 404);
      const request = (await c.req.json()) as { version: string; pin?: boolean; asset?: string };
      const onDisk = app.versions.find((item) => item.version === request.version);
      if (onDisk) {
        save(activate(app, onDisk, request.pin, now()));
        return c.json({ app: id, version: request.version }, 200);
      }
      const chosen = await choose(deps, app.repo, {
        ...(await optionsFor(deps, app)),
        version: request.version,
        asset: request.asset,
      });
      if (!chosen.ok) return c.json(chosen.body, chosen.status);
      const record = () =>
        activate(find(id) ?? app, versionOf(id, versionFrom(chosen), now()), request.pin, now());
      if (!run(id, chosen, record)) return c.json(busy(id), 409);
      return c.json({ app: id, version: request.version }, 202);
    })
    .delete("/installed/:id/versions", (c) => {
      const id = c.req.param("id");
      const app = find(id);
      if (!app) return c.json(notInstalled(id), 404);
      const old = oldVersions(app);
      const kept = { ...app, versions: app.versions.filter((version) => !old.includes(version)) };
      save(kept);
      const removed = old.map((version) => version.file);
      return c.json({ app: kept, removed, freed: diskUse(app) - diskUse(kept) }, 200);
    })
    .post("/updates/check", async (c) => {
      const statuses = await Promise.all(deps.store.read().installed.map((app) => check(deps, app, now())));
      deps.store.write((state) => ({
        ...state,
        installed: state.installed.map(
          (app) => statuses.find((status) => status.app.id === app.id)?.app ?? app,
        ),
      }));
      return c.json(
        statuses.map((status) => status.status),
        200,
      );
    })
    .post("/updates", async (c) => {
      const due = deps.store.read().installed.filter((app) => pendingUpdate(app) !== undefined);
      const started = await Promise.all(
        due.map(async (app) => {
          const chosen = await choose(deps, app.repo, await optionsFor(deps, app));
          if (!chosen.ok) return [];
          const record = () =>
            activate(find(app.id) ?? app, versionOf(app.id, versionFrom(chosen), now()), undefined, now());
          return run(app.id, chosen, record) ? [app.id] : [];
        }),
      );
      return c.json({ apps: started.flat() }, 202);
    });
};
