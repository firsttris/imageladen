import { join } from "node:path";
import { zValidator } from "@hono/zod-validator";
import { Hono } from "hono";
import { streamSSE } from "hono/streaming";
import type { ApiError } from "../../../shared/errors.ts";
import {
  installRequestSchema,
  openRequestSchema,
  type Progress,
  sandboxRequestSchema,
} from "../../../shared/installed.ts";
import { ensureCatalog, onNewCatalog } from "../../catalog/index.ts";
import type { Context } from "../../context.ts";
import { logFolder } from "../../housekeeping.ts";
import { install, planInstall, remove } from "../../installer/index.ts";
import { openApp } from "../../installer/open.ts";
import { startOf } from "../../installer/sandbox/index.ts";
import { setSandbox } from "../../installer/sandbox/switch.ts";
import type { Hold, Jobs } from "../../jobs.ts";
import { getInstalled, listInstalled } from "../../registry/index.ts";
import { apiError, invalidBody, isFailure, STATUS } from "./failure.ts";

/** How often a quiet event stream sends a comment: Bun ends a connection without traffic after its idle timeout */
const HEARTBEAT_MS = 5000;

/** Installed apps, installs with progress, removal and starting (PLAN.md, "Part 3: API") */
export const installedRoutes = (ctx: Context, jobs: Jobs, hold: Hold) =>
  new Hono()
    .get("/installed", (c) => c.json(listInstalled(ctx.db), 200))
    .post("/installed", zValidator("json", installRequestSchema, invalidBody), async (c) => {
      const request = c.req.valid("json");
      await ensureCatalog(ctx.catalog).catch(() => undefined);
      const plan = await planInstall(ctx, request.app, request);
      if (isFailure(plan)) return c.json(apiError(plan), STATUS[plan.code] ?? 400);
      const started = jobs.start(plan.id, async (report, signal) => {
        const result = await install(ctx, plan, { onProgress: report, signal });
        if (isFailure(result))
          report({ phase: "error", app: plan.id, code: result.code, params: result.params });
      });
      if (!started) return c.json({ code: "busy", params: { app: plan.id } } satisfies ApiError, 409);
      // A local app recognised by its digest is updated in place; the interface says so
      const recognised = plan.recognised && { name: plan.recognised.appName, version: plan.recognised.tag };
      return c.json(
        {
          app: plan.id,
          version: plan.release.tag,
          asset: plan.asset.name,
          size: plan.asset.size,
          ...(recognised ? { recognised } : {}),
        },
        202,
      );
    })
    .delete("/installed/:id", (c) => {
      const result = remove(ctx, c.req.param("id"));
      if (isFailure(result)) return c.json(apiError(result), STATUS[result.code] ?? 400);
      return c.json(result, 200);
    })
    // The body is optional: `{ extractAndRun: true }` after `fuse_missing`
    .post("/installed/:id/open", zValidator("json", openRequestSchema, invalidBody), async (c) => {
      const id = c.req.param("id");
      const app = getInstalled(ctx.db, id);
      const version = app?.versions.find((item) => item.version === app.activeVersion);
      if (!app || !version) return c.json({ code: "not_installed" } satisfies ApiError, 404);
      const result = await openApp(startOf(ctx.paths, app, version.file), {
        log: join(logFolder(ctx), `${id}.log`),
        extractAndRun: c.req.valid("json").extractAndRun === true,
      });
      if (!result.ok) return c.json({ code: result.code, params: { app: id } } satisfies ApiError, 409);
      return c.json({ started: version.version }, 200);
    })
    .put("/installed/:id/sandbox", zValidator("json", sandboxRequestSchema, invalidBody), async (c) => {
      const result = await setSandbox(ctx, c.req.param("id"), c.req.valid("json").on);
      if (isFailure(result)) return c.json(apiError(result), STATUS[result.code] ?? 400);
      return c.json(result, 200);
    })
    .get("/jobs", (c) => c.json(jobs.current(), 200))
    .delete("/jobs/:app", (c) =>
      jobs.cancel(c.req.param("app"))
        ? c.json({ cancelled: true }, 200)
        : c.json({ code: "not_found" } satisfies ApiError, 404),
    )
    .get("/events", (c) =>
      streamSSE(c, async (stream) => {
        // What runs already comes first, then every change as it happens
        const progressEvent = (progress: Progress) => ({ event: "progress", data: JSON.stringify(progress) });
        const queue = jobs.current().map(progressEvent);
        const unsubscribe = jobs.subscribe((progress) => queue.push(progressEvent(progress)));
        const forgetCatalog = onNewCatalog(ctx.db, () => queue.push({ event: "catalog", data: "new" }));
        // An open stream is an open interface: the service stays until it closes
        const release = hold();
        // The first comment goes out at once: the answer's headers only leave with the first bytes
        const sent = { at: 0 };
        try {
          while (!stream.aborted) {
            const next = queue.shift();
            if (next) await stream.writeSSE(next);
            else if (Date.now() - sent.at >= HEARTBEAT_MS) await stream.write(": alive\n\n");
            else {
              await stream.sleep(100);
              continue;
            }
            sent.at = Date.now();
          }
        } finally {
          unsubscribe();
          forgetCatalog();
          release();
        }
      }),
    );
