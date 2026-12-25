import { zValidator } from "@hono/zod-validator";
import { Hono } from "hono";
import { z } from "zod";
import type { ApiError } from "../../../shared/errors.ts";
import {
  modeRequestSchema,
  pendingUpdate,
  updateRequestSchema,
  versionRequestSchema,
} from "../../../shared/installed.ts";
import type { Context } from "../../context.ts";
import type { Jobs } from "../../jobs.ts";
import { getInstalled, listInstalled, setMode } from "../../registry/index.ts";
import {
  applyUpdate,
  checkUpdates,
  dropOldVersions,
  onDisk,
  planSwitch,
  planUpdate,
  switchVersion,
  update,
} from "../../updater/index.ts";
import { apiError, invalidBody, isFailure, STATUS } from "./failure.ts";

const DAY = 24 * 60 * 60 * 1000;

const reportFailure =
  (report: Parameters<Parameters<Jobs["start"]>[1]>[0], app: string) => (result: object) => {
    if (isFailure(result)) report({ phase: "error", app, code: result.code, params: result.params });
  };

/**
 * Updates, switching version, pinning and the update mode (PLAN.md, "Part 3: API"). What downloads runs as a
 * job with progress on `GET /api/events`; what only switches on disk answers at once.
 */
export const updatesRoutes = (ctx: Context, jobs: Jobs) =>
  new Hono()
    .post(
      "/updates/check",
      zValidator("json", z.object({ force: z.boolean().optional() }), invalidBody),
      async (c) => {
        // The interface checks on opening; a check younger than a day is answered from the database
        const { force } = c.req.valid("json");
        return c.json(await checkUpdates(ctx, force ? {} : { maxAgeMs: DAY }), 200);
      },
    )
    .post("/updates", (c) => {
      const due = listInstalled(ctx.db).filter((app) => pendingUpdate(app) !== undefined);
      const started = due.filter((app) =>
        jobs.start(
          app.id,
          (report, signal) =>
            update(ctx, app.id, { onProgress: report, signal }).then(reportFailure(report, app.id)),
          { queued: true },
        ),
      );
      return c.json({ apps: started.map((app) => app.id) }, 202);
    })
    .post("/installed/:id/update", zValidator("json", updateRequestSchema, invalidBody), async (c) => {
      const id = c.req.param("id");
      // `asset` is the file chosen when the release has several (`ambiguous_asset` lists them)
      const plan = await planUpdate(ctx, id, c.req.valid("json"));
      if (plan !== null && isFailure(plan)) return c.json(apiError(plan), STATUS[plan.code] ?? 400);
      if (plan === null) return c.json({ app: id, version: null }, 200);
      const started = jobs.start(id, (report, signal) =>
        applyUpdate(ctx, plan, { onProgress: report, signal }).then(reportFailure(report, id)),
      );
      if (!started) return c.json({ code: "busy", params: { app: id } } satisfies ApiError, 409);
      return c.json({ app: id, version: plan.release.tag }, 202);
    })
    .post("/installed/:id/version", zValidator("json", versionRequestSchema, invalidBody), async (c) => {
      const id = c.req.param("id");
      const request = c.req.valid("json");
      const app = getInstalled(ctx.db, id);
      if (!app) return c.json({ code: "not_installed", params: { app: id } } satisfies ApiError, 404);
      if (onDisk(app, request.version)) {
        const result = await switchVersion(ctx, id, request);
        if (isFailure(result)) return c.json(apiError(result), STATUS[result.code] ?? 400);
        return c.json({ app: id, version: result.app.activeVersion }, 200);
      }
      // Planned before the job, so a release with several files answers with them (`ambiguous_asset`)
      const plan = await planSwitch(ctx, id, request);
      if (isFailure(plan)) return c.json(apiError(plan), STATUS[plan.code] ?? 400);
      const started = jobs.start(id, (report, signal) =>
        switchVersion(ctx, id, { ...request, plan, onProgress: report, signal }).then(
          reportFailure(report, id),
        ),
      );
      if (!started) return c.json({ code: "busy", params: { app: id } } satisfies ApiError, 409);
      return c.json({ app: id, version: request.version }, 202);
    })
    // The versions besides the active and the pinned one, to free their space
    .delete("/installed/:id/versions", (c) => {
      const result = dropOldVersions(ctx, c.req.param("id"));
      if (isFailure(result)) return c.json(apiError(result), STATUS[result.code] ?? 400);
      return c.json(result, 200);
    })
    .patch("/installed/:id", zValidator("json", modeRequestSchema, invalidBody), (c) => {
      const id = c.req.param("id");
      if (!getInstalled(ctx.db, id))
        return c.json({ code: "not_installed", params: { app: id } } satisfies ApiError, 404);
      return c.json(setMode(ctx.db, id, c.req.valid("json").mode), 200);
    });
