import { Hono } from "hono";
import { catalogRoutes } from "./catalog-routes.ts";
import type { DemoDeps } from "./deps.ts";
import { installedRoutes } from "./installed-routes.ts";
import { systemRoutes } from "./system-routes.ts";
import { versionsRoutes } from "./versions-routes.ts";

/** The API of the service for the demo, in the page (PLAN.md, "Demo"); the interface cannot tell the difference */
export const demoApp = (deps: DemoDeps) =>
  new Hono()
    .basePath("/api")
    .route("/", catalogRoutes(deps))
    .route("/", installedRoutes(deps))
    .route("/", versionsRoutes(deps))
    .route("/", systemRoutes(deps))
    .all("*", (c) => c.json({ code: "not_found" }, 404));
