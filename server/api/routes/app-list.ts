import { zValidator } from "@hono/zod-validator";
import { Hono } from "hono";
import { appListSchema, type ImportStarted, type ListedApp } from "../../../shared/app-list.ts";
import { createGate, inPool } from "../../../shared/pool.ts";
import { ensureCatalog } from "../../catalog/index.ts";
import type { Context } from "../../context.ts";
import type { Jobs } from "../../jobs.ts";
import { listInstalled } from "../../registry/index.ts";
import { appListOf, installListed, planListed, presentApp } from "../../transfer/index.ts";
import { apiError, invalidBody, isFailure } from "./failure.ts";

/** Many apps at once would share the connection until each looked stuck */
const DOWNLOADS_AT_ONCE = 3;
const PLANS_AT_ONCE = 6;

/** The installed apps as a file and back (PLAN.md, "Taking the apps along") */
export const appListRoutes = (ctx: Context, jobs: Jobs) => {
  const gate = createGate(DOWNLOADS_AT_ONCE);

  const begin = async (app: ListedApp): Promise<ImportStarted> => {
    const nothing = { started: [], present: [], failed: [] };
    if (presentApp(ctx, app)) return { ...nothing, present: [app.name] };
    const plan = await planListed(ctx, app);
    if (isFailure(plan)) return { ...nothing, failed: [{ name: app.name, error: apiError(plan) }] };
    const started = jobs.start(plan.id, (report, signal) =>
      gate(async () => {
        const result = await installListed(ctx, app, plan, { onProgress: report, signal });
        if (isFailure(result))
          report({ phase: "error", app: plan.id, code: result.code, params: result.params });
      }),
    );
    return started
      ? { ...nothing, started: [{ id: plan.id, name: plan.name }] }
      : { ...nothing, failed: [{ name: app.name, error: { code: "busy", params: { app: plan.id } } }] };
  };

  return new Hono()
    .get("/app-list", (c) => c.json(appListOf(listInstalled(ctx.db)), 200))
    .post("/app-list", zValidator("json", appListSchema, invalidBody), async (c) => {
      await ensureCatalog(ctx.catalog).catch(() => undefined);
      const results = await inPool(PLANS_AT_ONCE, c.req.valid("json").apps, begin);
      const answer: ImportStarted = {
        started: results.flatMap((result) => result.started),
        present: results.flatMap((result) => result.present),
        failed: results.flatMap((result) => result.failed),
      };
      return c.json(answer, 202);
    });
};
