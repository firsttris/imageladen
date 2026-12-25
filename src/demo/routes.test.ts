import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, it } from "vitest";
import { createApp } from "../../server/api/app.ts";
import { createContext } from "../../server/context.ts";
import { demoApp } from "./app.ts";
import { demoGithub } from "./github.ts";
import { createDemoJobs } from "./jobs.ts";
import { createStore } from "./store.ts";

/** A route of an app as "METHOD /path", without the middleware and catch-all entries Hono lists too */
const routesOf = (app: { routes: { method: string; path: string }[] }) =>
  new Set(
    app.routes
      .filter((route) => route.method !== "ALL" && route.path.startsWith("/api/"))
      .map((route) => `${route.method} ${route.path}`),
  );

/**
 * A new route of the service needs its answer in the demo, a real one or `not_in_demo`; else the demo breaks
 * where the interface calls it, and nobody notices on GitHub Pages
 */
it("the demo answers every route of the service's API", () => {
  const ctx = createContext({ env: { HOME: mkdtempSync(join(tmpdir(), "imageladen-home-")) } });
  const service = routesOf(createApp({ token: "t", port: 1, ctx }));
  const demo = routesOf(
    demoApp({
      catalog: async () => ({ entries: [], featured: { collections: [] } }),
      github: demoGithub(fetch),
      store: createStore({ getItem: () => null, setItem: () => {} }),
      jobs: createDemoJobs(),
      download: () => {},
      now: () => new Date(),
    }),
  );
  // Server-Sent Events: the demo sends its progress through the page instead (src/demo/start.ts). The start code
  // is only in the URL a service opens, and a second window comes from the command line
  const notCalled = ["GET /api/events", "POST /api/start", "POST /api/open"];
  const missing = [...service].filter((route) => !demo.has(route) && !notCalled.includes(route));
  expect(service.size).toBeGreaterThan(20);
  expect(missing).toEqual([]);
});
