import { dirname, join, normalize } from "node:path";
import { fileURLToPath } from "node:url";
import { zValidator } from "@hono/zod-validator";
import { Hono } from "hono";
import { HTTPException } from "hono/http-exception";
import { z } from "zod";
import type { ApiError } from "../../shared/errors.ts";
import { versionInfo } from "../../shared/version.ts";
import { catalogSource } from "../catalog/index.ts";
import type { Context } from "../context.ts";
import { createJobs, type Hold } from "../jobs.ts";
import { launchDetached } from "../self/update.ts";
import { appListRoutes } from "./routes/app-list.ts";
import { appRoutes } from "./routes/apps.ts";
import { CATALOG_FILES, catalogRoutes } from "./routes/catalog.ts";
import { invalidBody } from "./routes/failure.ts";
import { installedRoutes } from "./routes/installed.ts";
import { type Restart, selfRoutes } from "./routes/self.ts";
import { settingsRoutes } from "./routes/settings.ts";
import { sourcesRoutes } from "./routes/sources.ts";
import { updatesRoutes } from "./routes/updates.ts";
import { hostGuard, originGuard, type StartCodes, tokenGuard } from "./security.ts";
import type { StaticFiles } from "./static.ts";

export type AppOptions = {
  token: string;
  /** The codes of the start URLs, each exchanged for the token once */
  startCodes?: StartCodes;
  port: number;
  ctx: Context;
  files?: StaticFiles;
  onActivity?: () => void;
  /** Keeps the service from ending while a job runs or an event stream is open */
  hold?: Hold;
  /** AppImages the user opened with Imageladen (`laden open <file>`): adoptable like the scan's finds */
  offered?: string[];
  restart?: Restart;
};

/** The REST API; routes call the core modules and hold no logic of their own (PLAN.md, "Part 3: API") */
/** The real restart: the new process starts apart, and this one ends once the answer has gone out */
const realRestart: Restart = {
  launch: launchDetached,
  exit: () => setTimeout(() => process.exit(0), 500),
};

const api = (
  ctx: Context,
  onActivity: () => void,
  offered: string[] = [],
  restart: Restart = realRestart,
  hold: Hold = () => () => {},
) => {
  const jobs = createJobs(hold);
  return new Hono()
    .use(async (_c, next) => {
      onActivity();
      await next();
    })
    .get("/version", (c) => c.json(versionInfo))
    .route("/", catalogRoutes(ctx))
    .route("/", appRoutes(ctx))
    .route("/", installedRoutes(ctx, jobs, hold))
    .route("/", updatesRoutes(ctx, jobs))
    .route("/", appListRoutes(ctx, jobs))
    .route("/", sourcesRoutes(ctx, offered))
    .route("/", settingsRoutes(ctx))
    .route("/", selfRoutes(ctx, restart, jobs));
};

export type ApiType = ReturnType<typeof api>;

/**
 * Icons of a catalog loaded from a local file, served from its folder. Images cannot send the token, and
 * these files are public catalog data, so only the Host check of the API applies to them.
 */
async function catalogFile(ctx: Context, path: string): Promise<Response | undefined> {
  const source = catalogSource(ctx.db);
  if (!source?.startsWith("file:")) return undefined;
  const relative = normalize(path).replace(/^(\.\.(\/|$))+/, "");
  const file = Bun.file(join(dirname(fileURLToPath(source)), relative));
  return (await file.exists())
    ? new Response(file, { headers: { "cache-control": "max-age=86400" } })
    : undefined;
}

/**
 * The interface renders README HTML from other projects. The service sanitizes it; this policy is the second
 * line: no scripts but our own, no frames, no forms, requests only to the service. Pictures may come from anywhere
 * over https, as READMEs embed them from many hosts.
 */
export const contentSecurityPolicy = (imageOrigins: string[] = []) =>
  [
    "default-src 'self'",
    "script-src 'self'",
    "style-src 'self' 'unsafe-inline'",
    ["img-src 'self' https: data:", ...imageOrigins].join(" "),
    "connect-src 'self'",
    "font-src 'self'",
    "object-src 'none'",
    "frame-src 'none'",
    "frame-ancestors 'none'",
    "base-uri 'none'",
    "form-action 'none'",
  ].join("; ");

/** The GitHub hosts as configured: a local mock in the e2e run is http, which `https:` does not cover */
const githubOrigins = (ctx: Context) =>
  [ctx.github.endpoints.raw, ctx.github.endpoints.web].flatMap((url) => {
    try {
      const { protocol, origin } = new URL(url);
      return protocol === "http:" ? [origin] : [];
    } catch {
      return [];
    }
  });

const withPolicy = (res: Response, policy: string) => {
  if (res.headers.get("content-type")?.startsWith("text/html")) {
    res.headers.set("content-security-policy", policy);
    res.headers.set("referrer-policy", "no-referrer");
  }
  return res;
};

const openedSchema = z.object({ file: z.string().startsWith("/").optional() });
const noWindow = { code: "not_found" } satisfies ApiError;

export function createApp(options: AppOptions) {
  const { token, startCodes, port, ctx, files, onActivity = () => {}, hold, restart } = options;
  const offered = [...(options.offered ?? [])];
  const policy = contentSecurityPolicy(githubOrigins(ctx));
  return (
    new Hono()
      .get("/healthz", (c) => c.text("ok"))
      .use("/api/*", originGuard(port))
      .post("/api/start", zValidator("json", z.object({ code: z.string() }), invalidBody), (c) =>
        startCodes?.redeem(c.req.valid("json").code)
          ? c.json({ token }, 200)
          : c.json({ code: "unauthorized" } satisfies ApiError, 401),
      )
      .use("/api/*", tokenGuard(token))
      // A second `laden open` asks for a window of this service (server/running.ts)
      .post("/api/open", zValidator("json", openedSchema, invalidBody), (c) => {
        const { file } = c.req.valid("json");
        if (file && !offered.includes(file)) offered.push(file);
        onActivity();
        return startCodes ? c.json({ code: startCodes.issue() }, 200) : c.json(noWindow, 404);
      })
      .route("/api", api(ctx, onActivity, offered, restart, hold))
      .all("/api/*", (c) => c.json({ code: "not_found" } satisfies ApiError, 404))
      .use(`${CATALOG_FILES}*`, hostGuard(port))
      .get(
        `${CATALOG_FILES}*`,
        async (c) => (await catalogFile(ctx, c.req.path.slice(CATALOG_FILES.length))) ?? c.notFound(),
      )
      .get("*", async (c) => {
        const res = files && (await files(c.req.path));
        return res ? withPolicy(res, policy) : c.notFound();
      })
      .onError((error, c) => {
        // A body that is no JSON at all is the caller's mistake, like one that does not fit its schema
        if (error instanceof HTTPException && error.status === 400)
          return c.json({ code: "invalid_input" } satisfies ApiError, 400);
        console.error(error);
        return c.json({ code: "internal" } satisfies ApiError, 500);
      })
  );
}
