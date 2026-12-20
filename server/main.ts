#!/usr/bin/env bun
import { parseArgs } from "node:util";
import type { StaticFiles } from "./api/static.ts";
import { runCli } from "./cli/index.ts";
import { processIo } from "./cli/output.ts";
import { createContext } from "./context.ts";
import { DEFAULT_PORT, serve } from "./serve.ts";

/**
 * The one binary is service and command line (PLAN.md, "Command line"). `serve` starts the service; every
 * other command runs in this process. The compiled binary passes the embedded interface and catalog snapshot.
 */
export type Embedded = { files?: StaticFiles; snapshot?: string };

export async function main(argv: string[], embedded: Embedded = {}): Promise<void> {
  if (argv[0] === "serve") {
    const { values } = parseArgs({
      args: argv.slice(1),
      options: { port: { type: "string" }, token: { type: "string" }, "no-exit": { type: "boolean" } },
    });
    const url = serve({
      port: Number(values.port ?? DEFAULT_PORT),
      token: values.token,
      exitWhenIdle: !values["no-exit"],
      files: embedded.files,
      ctx: createContext({ snapshot: embedded.snapshot }),
    });
    console.error(`Imageladen is running at ${url.href}`);
    return;
  }
  process.exitCode = await runCli(argv, {
    io: processIo,
    context: () => createContext({ snapshot: embedded.snapshot }),
  });
}

if (import.meta.main) await main(process.argv.slice(2));
