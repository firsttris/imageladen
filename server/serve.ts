import { join } from "node:path";
import { createApp } from "./api/app.ts";
import { randomToken } from "./api/security.ts";
import { diskFiles, type StaticFiles } from "./api/static.ts";
import { createIdleTimer, IDLE_TIMEOUT_MS } from "./lifecycle.ts";

export type ServeOptions = { port: number; token?: string; exitWhenIdle: boolean; files?: StaticFiles };

export const DEFAULT_PORT = 47800;

/** Starts the service on 127.0.0.1; returns the start URL that carries the token */
export function serve({ port, token = randomToken(), exitWhenIdle, files }: ServeOptions): URL {
  const idle = createIdleTimer(IDLE_TIMEOUT_MS, () => {
    if (exitWhenIdle) process.exit(0);
  });
  const app = createApp({
    token,
    port,
    files: files ?? diskFiles(join(import.meta.dir, "..", "dist")),
    onActivity: idle.touch,
  });
  const server = Bun.serve({ hostname: "127.0.0.1", port, fetch: app.fetch });
  const url = new URL(`http://127.0.0.1:${server.port}/`);
  url.searchParams.set("token", token);
  return url;
}
