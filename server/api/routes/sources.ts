import { zValidator } from "@hono/zod-validator";
import { Hono } from "hono";
import type { ApiError } from "../../../shared/errors.ts";
import { adoptRequestSchema } from "../../../shared/scan.ts";
import { githubPreviewRequestSchema } from "../../../shared/sources.ts";
import { ensureCatalog } from "../../catalog/index.ts";
import type { Context } from "../../context.ts";
import { adopt, planAdopt } from "../../scanner/adopt.ts";
import { scan } from "../../scanner/index.ts";
import { previewGithub } from "../../sources/index.ts";
import { apiError, isFailure, STATUS } from "./failure.ts";

const invalid = (result: { success: boolean }, c: { json: (body: ApiError, status: 400) => Response }) => {
  if (!result.success) return c.json({ code: "invalid_input" }, 400);
};

/** "Add from GitHub", the scan and adopting (PLAN.md, "Part 3: API") */
export const sourcesRoutes = (ctx: Context) =>
  new Hono()
    .post("/sources/github/preview", zValidator("json", githubPreviewRequestSchema, invalid), async (c) => {
      await ensureCatalog(ctx.catalog).catch(() => undefined);
      const preview = await previewGithub(ctx, c.req.valid("json").url);
      if (isFailure(preview)) return c.json(apiError(preview), STATUS[preview.code] ?? 400);
      return c.json(preview, 200);
    })
    .get("/scan", async (c) => {
      await ensureCatalog(ctx.catalog).catch(() => undefined);
      return c.json(scan(ctx), 200);
    })
    .post("/scan/adopt", zValidator("json", adoptRequestSchema, invalid), async (c) => {
      const request = c.req.valid("json");
      // Only a file the scan lists: the interface cannot make the service move and run any file on disk
      if (!scan(ctx).some((item) => item.path === request.path))
        return c.json({ code: "not_scanned", params: { path: request.path } } satisfies ApiError, 404);
      const plan = planAdopt(ctx, request.path, { repo: request.repo });
      if (isFailure(plan)) return c.json(apiError(plan), STATUS[plan.code] ?? 400);
      const result = await adopt(ctx, plan);
      if (isFailure(result)) return c.json(apiError(result), STATUS[result.code] ?? 400);
      return c.json(result, 200);
    });
