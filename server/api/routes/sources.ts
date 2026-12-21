import { statSync } from "node:fs";
import { zValidator } from "@hono/zod-validator";
import { Hono } from "hono";
import type { ApiError } from "../../../shared/errors.ts";
import { adoptRequestSchema, type ScanItem } from "../../../shared/scan.ts";
import { githubPreviewRequestSchema } from "../../../shared/sources.ts";
import { ensureCatalog } from "../../catalog/index.ts";
import type { Context } from "../../context.ts";
import { canonical } from "../../paths.ts";
import { adopt, planAdopt } from "../../scanner/adopt.ts";
import { markDuplicates } from "../../scanner/duplicates.ts";
import { describeFile, heldFiles, scan } from "../../scanner/index.ts";
import { previewGithub } from "../../sources/index.ts";
import { apiError, invalidBody, isFailure, STATUS } from "./failure.ts";

const isFile = (path: string) => statSync(path, { throwIfNoEntry: false })?.isFile() === true;

/**
 * The scan's finds plus the files the user opened with Imageladen (a double click on an AppImage), as long as
 * they are still there and no installed app holds them
 */
function adoptable(ctx: Context, offered: string[]): ScanItem[] {
  const found = scan(ctx);
  const held = heldFiles(ctx);
  // Compared by resolved path: the file manager may pass /var/home/… where the scan found /home/…
  const listed = new Set(found.map((item) => canonical(item.path)));
  const extra = offered
    .filter((path) => isFile(path) && !held.has(canonical(path)) && !listed.has(canonical(path)))
    .map((path) => describeFile(ctx, path));
  return [...extra, ...found];
}

/** "Add from GitHub", the scan and adopting (PLAN.md, "Part 3: API") */
export const sourcesRoutes = (ctx: Context, offered: string[] = []) =>
  new Hono()
    .post(
      "/sources/github/preview",
      zValidator("json", githubPreviewRequestSchema, invalidBody),
      async (c) => {
        await ensureCatalog(ctx.catalog).catch(() => undefined);
        const preview = await previewGithub(ctx, c.req.valid("json").url);
        if (isFailure(preview)) return c.json(apiError(preview), STATUS[preview.code] ?? 400);
        return c.json(preview, 200);
      },
    )
    .get("/scan", async (c) => {
      await ensureCatalog(ctx.catalog).catch(() => undefined);
      return c.json(await markDuplicates(ctx, adoptable(ctx, offered)), 200);
    })
    .post("/scan/adopt", zValidator("json", adoptRequestSchema, invalidBody), async (c) => {
      const request = c.req.valid("json");
      // Only a file the scan lists: the interface cannot make the service move and run any file on disk
      if (!adoptable(ctx, offered).some((item) => item.path === request.path))
        return c.json({ code: "not_scanned", params: { path: request.path } } satisfies ApiError, 404);
      const plan = planAdopt(ctx, request.path, { repo: request.repo });
      if (isFailure(plan)) return c.json(apiError(plan), STATUS[plan.code] ?? 400);
      const result = await adopt(ctx, plan);
      if (isFailure(result)) return c.json(apiError(result), STATUS[result.code] ?? 400);
      return c.json(result, 200);
    });
