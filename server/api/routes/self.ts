import { Hono } from "hono";
import { versionInfo } from "../../../shared/version.ts";
import type { Context } from "../../context.ts";
import type { Jobs } from "../../jobs.ts";
import { type Launch, restartSelf, selfStatus } from "../../self/update.ts";
import { apiError, STATUS } from "./failure.ts";

/** How Imageladen restarts itself; passed in, so tests see the start without a process starting or ending */
export type Restart = { launch: Launch; exit: () => void };

/** Imageladen itself (PLAN.md, "Self-update"): whether a newer version is there or installed, and the restart */
const running = (jobs: Jobs) =>
  jobs.current().some((job) => job.phase === "download" || job.phase === "setup");

export const selfRoutes = (ctx: Context, restart: Restart, jobs: Jobs) =>
  new Hono()
    .get("/self", async (c) => c.json(await selfStatus(ctx, versionInfo.version), 200))
    .post("/self/restart", async (c) => {
      const result = await restartSelf(ctx, restart.launch, restart.exit, running(jobs));
      return result.ok
        ? c.json({ restarting: true }, 202)
        : c.json(apiError(result), STATUS[result.code] ?? 409);
    });
