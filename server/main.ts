#!/usr/bin/env bun
import { parseArgs } from "node:util";
import type { StaticFiles } from "./api/static.ts";
import { runCli, serveHelp } from "./cli/index.ts";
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

/** What a parser of options returns; its message when they are wrong */
function parsed<T>(parse: () => T): T | string {
  try {
    return parse();
  } catch (error) {
    return (error as Error).message;
  }
}

const parseOpen = (args: string[]) =>
  parsed(() =>
    parseArgs({
      args,
      allowPositionals: true,
      options: { updates: { type: "boolean" }, installed: { type: "boolean" } },
    }),
  );

const PORT = /^\d{1,5}$/;

const parseServe = (args: string[]) =>
  parsed(() => {
    const { values } = parseArgs({
      args,
      options: { port: { type: "string" }, token: { type: "string" }, "no-exit": { type: "boolean" } },
    });
    const port = values.port ?? String(DEFAULT_PORT);
    if (!PORT.test(port) || Number(port) > 65535) throw new Error(`not a port: ${port}`);
    return { ...values, port: Number(port) };
  });

const refuse = (message: string) => {
  process.exitCode = print(processIo, false, usage(message));
};

export async function main(argv: string[], embedded: Embedded = {}): Promise<void> {
  const help = argv.includes("--help") || argv.includes("-h");
  if (argv[0] === "serve" && !help) {
    const values = parseServe(argv.slice(1));
    if (typeof values === "string") return refuse(`${values}\n\n${serveHelp}`);
    const url = serve({
      port: values.port,
      token: values.token,
      exitWhenIdle: !values["no-exit"],
      files: embedded.files,
      ctx: createContext({ snapshot: embedded.snapshot }),
    });
    console.error(`Imageladen is running at ${url.href}`);
    return;
  }
  // The AppImage started without a command (start menu, double click) opens the interface, as `laden open` does
  if ((argv[0] === "open" && !help) || (argv.length === 0 && ownImage(process.env))) {
    const options = parseOpen(argv.slice(1));
    if (typeof options === "string") return refuse(options);
    const { values, positionals } = options;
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
