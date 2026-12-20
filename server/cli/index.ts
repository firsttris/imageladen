import { parseArgs } from "node:util";
import { EXIT, type ExitCode } from "../../shared/exit-codes.ts";
import { versionInfo } from "../../shared/version.ts";
import type { Context } from "../context.ts";
import { info, infoHelp, readme, readmeHelp, releases, releasesHelp } from "./apps.ts";
import { type Io, print, usage } from "./output.ts";
import { search, searchHelp } from "./search.ts";

/*
 * The command line (PLAN.md, "Command line (also for agents)"). Every command takes --json and --help, never
 * prompts, and ends with a fixed exit code. Commands use the core modules directly; no service needs to run.
 */

export const USAGE = `usage: laden <command> [options]

commands:
  search <text>   search the catalog
  info <app>      what the catalog knows about an app (id or owner/repo)
  readme <app>    the project's README
  releases <app>  the releases with their files
  open            start the service and open the interface
  serve           the service only

options (every command):
  --json      one JSON document on stdout
  --help      help for a command, with examples
  --version   print the version

exit codes: 0 success, 1 error, 2 wrong usage, 3 not found, 4 ambiguous, 5 network or GitHub rate limit`;

const HELP: Record<string, string> = {
  search: searchHelp,
  info: infoHelp,
  readme: readmeHelp,
  releases: releasesHelp,
};

export type CliDeps = { io: Io; context: () => Context };

export async function runCli(argv: string[], { io, context }: CliDeps): Promise<ExitCode> {
  const parsed = (() => {
    try {
      return parseArgs({
        args: argv,
        allowPositionals: true,
        options: {
          help: { type: "boolean", short: "h" },
          version: { type: "boolean" },
          json: { type: "boolean" },
          category: { type: "string" },
          sort: { type: "string" },
          limit: { type: "string" },
        },
      });
    } catch (error) {
      return (error as Error).message;
    }
  })();
  if (typeof parsed === "string") return print(io, argv.includes("--json"), usage(parsed));
  const { values, positionals } = parsed;
  const [command, ...rest] = positionals;
  const json = values.json === true;
  if (values.version) {
    io.out(json ? JSON.stringify(versionInfo) : versionInfo.version);
    return EXIT.ok;
  }
  if (command === undefined || (values.help && !HELP[command])) {
    io.out(USAGE);
    return command === undefined && !values.help ? EXIT.usage : EXIT.ok;
  }
  if (values.help) {
    io.out(HELP[command] ?? USAGE);
    return EXIT.ok;
  }
  switch (command) {
    case "search":
      if (rest.length === 0) return print(io, json, usage(`search needs a text\n\n${searchHelp}`));
      return print(io, json, await search(context(), { text: rest, ...values }));
    case "info":
      return print(io, json, await info(context(), rest));
    case "readme":
      return print(io, json, await readme(context(), rest));
    case "releases":
      return print(io, json, await releases(context(), rest));
    default:
      return print(io, json, usage(`unknown command: ${command}`));
  }
}
