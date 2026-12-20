import { zValidator } from "@hono/zod-validator";
import { Hono } from "hono";
import { streamSSE } from "hono/streaming";
import type { ApiError } from "../../../shared/errors.ts";
import { installRequestSchema } from "../../../shared/installed.ts";
import { ensureCatalog } from "../../catalog/index.ts";
import type { Context } from "../../context.ts";
import { type Failure, install, planInstall, remove } from "../../installer/index.ts";
import { openApp } from "../../installer/open.ts";
import type { Jobs } from "../../jobs.ts";
import { getInstalled, listInstalled } from "../../registry/index.ts";

/** HTTP status for the installer's error codes */
const STATUS: Record<string, 400 | 404 | 409 | 429 | 502> = {
  not_found: 404,
  not_installed: 404,
  version_not_found: 404,
  no_release: 404,
  no_matching_asset: 404,
  ambiguous_asset: 409,
  busy: 409,
  rate_limited: 429,
  github_unavailable: 502,
};

const apiError = (failure: Failure) => {
  const params = {
    ...failure.params,
    ...(failure.candidates ? { candidates: failure.candidates.join("\n") } : {}),
  };
  return { code: failure.code, ...(Object.keys(params).length > 0 ? { params } : {}) } as ApiError;
};

const isFailure = (value: object): value is Failure => "ok" in value && value.ok === false;

/** Installed apps, installs with progress, removal and starting (PLAN.md, "Part 3: API") */
export const installedRoutes = (ctx: Context, jobs: Jobs) =>
  new Hono()
    .get("/installed", (c) => c.json(listInstalled(ctx.db), 200))
    .post(
      "/installed",
      zValidator("json", installRequestSchema, (result, c) => {
        if (!result.success) return c.json({ code: "invalid_input" } satisfies ApiError, 400);
      }),
      async (c) => {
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
        return c.json(
          { app: plan.id, version: plan.release.tag, asset: plan.asset.name, size: plan.asset.size },
          202,
        );
      },
    )
    .delete("/installed/:id", (c) => {
      const result = remove(ctx, c.req.param("id"));
      if (isFailure(result)) return c.json(apiError(result), STATUS[result.code] ?? 400);
      return c.json(result, 200);
    })
    .post("/installed/:id/open", (c) => {
      const app = getInstalled(ctx.db, c.req.param("id"));
      const version = app?.versions.find((item) => item.version === app.activeVersion);
      if (!version) return c.json({ code: "not_installed" } satisfies ApiError, 404);
      openApp(version.file);
      return c.json({ started: version.version }, 200);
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
        const queue = jobs.current().map((progress) => JSON.stringify(progress));
        const unsubscribe = jobs.subscribe((progress) => queue.push(JSON.stringify(progress)));
        stream.onAbort(unsubscribe);
        while (!stream.aborted) {
          const next = queue.shift();
          if (next) await stream.writeSSE({ event: "progress", data: next });
          else await stream.sleep(100);
        }
      }),
    );
