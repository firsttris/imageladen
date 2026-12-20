import { join } from "node:path";
import { createApp } from "./api/app.ts";
import { randomToken } from "./api/security.ts";
import { diskFiles, type StaticFiles } from "./api/static.ts";
import { ensureCatalog } from "./catalog/index.ts";
import type { Context } from "./context.ts";
import { createIdleTimer, IDLE_TIMEOUT_MS } from "./lifecycle.ts";

export type ServeOptions = {
  port: number;
  token?: string;
  exitWhenIdle: boolean;
  files?: StaticFiles;
  ctx: Context;
};

export const DEFAULT_PORT = 47800;

/** Starts the service on 127.0.0.1; returns the start URL that carries the token */
export function serve({ port, token = randomToken(), exitWhenIdle, files, ctx }: ServeOptions): URL {
  const idle = createIdleTimer(IDLE_TIMEOUT_MS, () => {
    if (exitWhenIdle) process.exit(0);
  });
  // The Host check needs the port actually bound, which differs from the requested one for port 0
  const server = Bun.serve({ hostname: "127.0.0.1", port, fetch: (request) => app.fetch(request) });
  const app = createApp({
    token,
    port: server.port ?? port,
    ctx,
    files: files ?? diskFiles(join(import.meta.dir, "..", "dist")),
    onActivity: idle.touch,
  });
  // The first start loads the catalog in the background, so the interface shows something right away
  ensureCatalog(ctx.catalog).catch((error) => console.error(`catalog: ${(error as Error).message}`));
  const url = new URL(`http://127.0.0.1:${server.port}/`);
  url.searchParams.set("token", token);
  return url;
}
