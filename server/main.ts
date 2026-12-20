#!/usr/bin/env bun
import { parseArgs } from "node:util";
import type { StaticFiles } from "./api/static.ts";
import { runCli } from "./cli/index.ts";
import { print, processIo, usage } from "./cli/output.ts";
import { createContext } from "./context.ts";
import { openInterface } from "./open.ts";
import { ownImage } from "./self/index.ts";
import { DEFAULT_PORT, serve } from "./serve.ts";

/**
 * The one binary is service and command line (PLAN.md, "Command line"). `serve` starts the service; every
 * other command runs in this process. The compiled binary passes the embedded interface and catalog snapshot.
 */
export type Embedded = { files?: StaticFiles; snapshot?: string };

/** The options of `laden open`; a message when they are wrong */
function parseOpen(args: string[]) {
  try {
    return parseArgs({
      args,
      allowPositionals: true,
      options: { updates: { type: "boolean" }, installed: { type: "boolean" } },
    });
  } catch (error) {
    return (error as Error).message;
  }
}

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
  // The AppImage started without a command (start menu, double click) opens the interface, as `laden open` does
  const help = argv.includes("--help") || argv.includes("-h");
  if ((argv[0] === "open" && !help) || (argv.length === 0 && ownImage(process.env))) {
    const parsed = parseOpen(argv.slice(1));
    if (typeof parsed === "string") {
      process.exitCode = print(processIo, false, usage(parsed));
      return;
    }
    const { values, positionals } = parsed;
    const page = values.updates ? "updates" : values.installed ? "installed" : "start";
    const ctx = createContext({ snapshot: embedded.snapshot });
    await openInterface({ ctx, io: processIo, file: positionals[0], page, files: embedded.files });
    return;
  }
  process.exitCode = await runCli(argv, {
    io: processIo,
    context: () => createContext({ snapshot: embedded.snapshot }),
  });
}

if (import.meta.main) await main(process.argv.slice(2));
