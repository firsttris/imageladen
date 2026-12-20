#!/usr/bin/env bun
import { parseArgs } from "node:util";
import { versionInfo } from "../shared/version.ts";
import { DEFAULT_PORT, serve } from "./serve.ts";

/*
 * The one binary is service and command line (PLAN.md, "Command line"). The commands come step by step;
 * this entry dispatches them.
 */

const USAGE = `usage: laden <command> [options]

commands:
  serve [--port n] [--token t] [--no-exit]   the service only

options:
  --version   print the version
  --help      this text`;

const { values, positionals } = parseArgs({
  allowPositionals: true,
  strict: false,
  options: {
    help: { type: "boolean", short: "h" },
    version: { type: "boolean" },
    port: { type: "string" },
    token: { type: "string" },
    "no-exit": { type: "boolean" },
  },
});

const command = positionals[0];

if (values.version) {
  console.log(versionInfo.version);
} else if (values.help || command === undefined) {
  console.log(USAGE);
} else if (command === "serve") {
  const url = serve({
    port: Number(values.port ?? DEFAULT_PORT),
    token: typeof values.token === "string" ? values.token : undefined,
    exitWhenIdle: !values["no-exit"],
  });
  console.error(`Imageladen is running at ${url.href}`);
} else {
  console.error(`unknown command: ${command}\n\n${USAGE}`);
  process.exit(2);
}
