import { join, normalize } from "node:path";
import { catalog, featured } from "./fixtures.ts";

/**
 * The demo for the e2e run as GitHub Pages serves it: the static build (`bun run build:demo`) with the fixture
 * catalog in `catalog/` next to it. GitHub itself is routed to the mock by the tests (e2e/demo.spec.ts).
 */
export const DEMO_PORT = 47897;
const root = join(import.meta.dirname, "..", "dist-demo");

const files: Record<string, () => Response> = {
  "/catalog/catalog.json": () => Response.json(catalog),
  "/catalog/featured.json": () => Response.json(featured),
};

if (import.meta.main)
  Bun.serve({
    hostname: "127.0.0.1",
    port: DEMO_PORT,
    fetch: async (request) => {
      const { pathname } = new URL(request.url);
      if (pathname === "/healthz") return new Response("ok");
      const fixture = files[pathname];
      if (fixture) return fixture();
      const file = Bun.file(join(root, normalize(pathname === "/" ? "/index.html" : pathname)));
      return (await file.exists()) ? new Response(file) : new Response("Not Found", { status: 404 });
    },
  });
