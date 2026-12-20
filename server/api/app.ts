import { Hono } from "hono";
import type { ApiError } from "../../shared/errors.ts";
import { versionInfo } from "../../shared/version.ts";
import { guard } from "./security.ts";
import type { StaticFiles } from "./static.ts";

export type AppOptions = { token: string; port: number; files?: StaticFiles; onActivity?: () => void };

/** The REST API; routes call the core modules and hold no logic of their own (PLAN.md, "Part 3: API") */
const api = (onActivity: () => void) =>
  new Hono()
    .use(async (_c, next) => {
      onActivity();
      await next();
    })
    .get("/version", (c) => c.json(versionInfo));

export type ApiType = ReturnType<typeof api>;

export function createApp({ token, port, files, onActivity = () => {} }: AppOptions) {
  return new Hono()
    .get("/healthz", (c) => c.text("ok"))
    .use("/api/*", guard(token, port))
    .route("/api", api(onActivity))
    .all("/api/*", (c) => c.json({ code: "not_found" } satisfies ApiError, 404))
    .get("*", async (c) => (files && (await files(c.req.path))) ?? c.notFound())
    .onError((error, c) => {
      console.error(error);
      return c.json({ code: "internal" } satisfies ApiError, 500);
    });
}
