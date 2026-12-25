import { join } from "node:path";
import { createApp } from "./api/app.ts";
import { createStartCodes, randomToken } from "./api/security.ts";
import { diskFiles, type StaticFiles } from "./api/static.ts";
import { ensureCatalog } from "./catalog/index.ts";
import type { Context } from "./context.ts";
import { tidyUp } from "./housekeeping.ts";
import { createIdleTimer, IDLE_TIMEOUT_MS } from "./lifecycle.ts";
import { announce } from "./running.ts";
import { renewTimer } from "./timer/index.ts";

export type ServeOptions = {
  port: number;
  token?: string;
  /** The start URL carries a code that works once instead of the token, for a URL other users could see */
  withStartCode?: boolean;
  exitWhenIdle: boolean;
  files?: StaticFiles;
  ctx: Context;
  /** Take any free port when `port` is taken, e.g. by a service already running in another session */
  anyPortIfTaken?: boolean;
  /** AppImages opened with Imageladen, offered for adopting (`laden open <file>`) */
  offered?: string[];
  /** How long without activity until the service ends, and how it does; tests shorten and watch it */
  idle?: { timeoutMs: number; exit: () => void };
};

export const DEFAULT_PORT = 47800;

/**
 * Bun closes a connection without an answer after ten seconds. An answer that asks GitHub up to three times (feed,
 * API, feed) for at most 20 seconds each (server/github/http.ts) takes longer when GitHub does not respond
 */
const ANSWER_WITHIN_S = 90;

function bind(
  port: number,
  anyPortIfTaken: boolean,
  fetch: (request: Request) => Response | Promise<Response>,
) {
  try {
    return Bun.serve({ hostname: "127.0.0.1", port, fetch, idleTimeout: ANSWER_WITHIN_S });
  } catch (error) {
    if (!anyPortIfTaken || (error as NodeJS.ErrnoException).code !== "EADDRINUSE") throw error;
    return Bun.serve({ hostname: "127.0.0.1", port: 0, fetch, idleTimeout: ANSWER_WITHIN_S });
  }
}

/** Starts the service on 127.0.0.1; returns the start URL that carries the token, or the start code */
export function serve(options: ServeOptions): URL {
  const { port, token = randomToken(), exitWhenIdle, files, offered } = options;
  const ctx = { ...options.ctx, catalog: { ...options.ctx.catalog, inBackground: true } };
  const { timeoutMs, exit } = options.idle ?? { timeoutMs: IDLE_TIMEOUT_MS, exit: () => process.exit(0) };
  const startCodes = options.withStartCode ? createStartCodes() : undefined;
  // Bound before the idle timer starts, so a refused port leaves no timer behind that would end the process
  const server = bind(port, options.anyPortIfTaken === true, (request) => app.fetch(request));
  const idle = createIdleTimer(timeoutMs, () => {
    if (exitWhenIdle) exit();
  });
  // The Host check needs the port actually bound, which differs from the requested one for port 0
  const app = createApp({
    token,
    startCodes,
    port: server.port ?? port,
    ctx,
    files: files ?? diskFiles(join(import.meta.dir, "..", "dist")),
    onActivity: idle.touch,
    hold: idle.hold,
    offered,
  });
  // The first start loads the catalog in the background, so the interface shows something right away
  ensureCatalog(ctx.catalog).catch((error) => console.error(`catalog: ${(error as Error).message}`));
  if (options.withStartCode) announce(ctx, { port: server.port ?? port, token });
  tidyUp(ctx);
  renewTimer(ctx);
  const url = new URL(`http://127.0.0.1:${server.port}/`);
  if (startCodes) url.searchParams.set("code", startCodes.issue());
  else url.searchParams.set("token", token);
  return url;
}
