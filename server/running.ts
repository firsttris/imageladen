import { readFileSync, rmSync } from "node:fs";
import { request } from "node:http";
import { join } from "node:path";
import { z } from "zod";
import { versionInfo } from "../shared/version.ts";
import type { Context } from "./context.ts";
import { replaceFile } from "./files.ts";

/**
 * Where the running service is, for the next `laden open`: it opens a window of that service instead of starting a
 * second one beside it (PLAN.md, "Architecture"). The file holds the token of the start, so only the user may
 * read it, like the database.
 */
const runningSchema = z.object({
  port: z.number().int(),
  token: z.string(),
  pid: z.number().int(),
  version: z.string(),
});
export type Running = z.infer<typeof runningSchema>;

const fileOf = (ctx: Context) => join(ctx.paths.data, "service.json");

function read(ctx: Context): Running | undefined {
  try {
    return runningSchema.parse(JSON.parse(readFileSync(fileOf(ctx), "utf8")));
  } catch {
    return undefined;
  }
}

/** Notes this process as the running service; the note goes with it, unless another service has replaced it */
export function announce(ctx: Context, { port, token }: Pick<Running, "port" | "token">): void {
  const own: Running = { port, token, pid: process.pid, version: versionInfo.version };
  try {
    replaceFile(fileOf(ctx), JSON.stringify(own), 0o600);
  } catch {
    // A full disk is a reason to open Imageladen, not to refuse: the next start gets a service of its own
    rmSync(fileOf(ctx), { force: true });
    return;
  }
  process.once("exit", () => {
    if (read(ctx)?.pid === process.pid) rmSync(fileOf(ctx), { force: true });
  });
}

const isAlive = (pid: number): boolean => {
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
};

/** Enough for a service busy with a catalog, little for one that hangs: a new one is started then */
const ANSWER_TIMEOUT_MS = 3000;

/**
 * Posts to the service on this computer; the answer's body, undefined for anything but 200. Not with `fetch`: that
 * would send the token to the proxy of `http_proxy`, also for 127.0.0.1
 */
const post = (url: URL, token: string, body: object): Promise<string | undefined> =>
  new Promise((resolve) => {
    const headers = { authorization: `Bearer ${token}`, "content-type": "application/json" };
    const signal = AbortSignal.timeout(ANSWER_TIMEOUT_MS);
    const sent = request(url, { method: "POST", headers, signal }, (res) => {
      const chunks: Buffer[] = [];
      res.on("data", (chunk: Buffer) => chunks.push(chunk));
      res.on("error", () => resolve(undefined));
      res.on("end", () => resolve(res.statusCode === 200 ? Buffer.concat(chunks).toString() : undefined));
    });
    sent.on("error", () => resolve(undefined));
    sent.end(JSON.stringify(body));
  });

/**
 * The start URL of a new window of the running service, which offers the file for adopting. Undefined when there is
 * none, when it does not answer, and when it is another version: after an update the new one is wanted
 */
export async function askRunning(ctx: Context, file?: string): Promise<URL | undefined> {
  const running = read(ctx);
  if (!running || running.version !== versionInfo.version || !isAlive(running.pid)) return undefined;
  const url = new URL(`http://127.0.0.1:${running.port}/`);
  try {
    const answer = await post(new URL("/api/open", url), running.token, { file });
    if (answer === undefined) return undefined;
    url.searchParams.set("code", z.object({ code: z.string() }).parse(JSON.parse(answer)).code);
    return url;
  } catch {
    return undefined;
  }
}
