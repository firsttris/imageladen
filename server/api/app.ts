import { dirname, join, normalize } from "node:path";
import { fileURLToPath } from "node:url";
import { Hono } from "hono";
import type { ApiError } from "../../shared/errors.ts";
import { versionInfo } from "../../shared/version.ts";
import { catalogSource } from "../catalog/index.ts";
import type { Context } from "../context.ts";
import { appRoutes } from "./routes/apps.ts";
import { CATALOG_FILES, catalogRoutes } from "./routes/catalog.ts";
import { guard, hostGuard } from "./security.ts";
import type { StaticFiles } from "./static.ts";

export type AppOptions = {
  token: string;
  port: number;
  ctx: Context;
  files?: StaticFiles;
  onActivity?: () => void;
};

/** The REST API; routes call the core modules and hold no logic of their own (PLAN.md, "Part 3: API") */
const api = (ctx: Context, onActivity: () => void) =>
  new Hono()
    .use(async (_c, next) => {
      onActivity();
      await next();
    })
    .get("/version", (c) => c.json(versionInfo))
    .route("/", catalogRoutes(ctx))
    .route("/", appRoutes(ctx));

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

export function createApp({ token, port, ctx, files, onActivity = () => {} }: AppOptions) {
  return new Hono()
    .get("/healthz", (c) => c.text("ok"))
    .use("/api/*", guard(token, port))
    .route("/api", api(ctx, onActivity))
    .all("/api/*", (c) => c.json({ code: "not_found" } satisfies ApiError, 404))
    .use(`${CATALOG_FILES}*`, hostGuard(port))
    .get(
      `${CATALOG_FILES}*`,
      async (c) => (await catalogFile(ctx, c.req.path.slice(CATALOG_FILES.length))) ?? c.notFound(),
    )
    .get("*", async (c) => (files && (await files(c.req.path))) ?? c.notFound())
    .onError((error, c) => {
      console.error(error);
      return c.json({ code: "internal" } satisfies ApiError, 500);
    });
}
