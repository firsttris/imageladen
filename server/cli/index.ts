import { parseArgs } from "node:util";
import { EXIT, type ExitCode } from "../../shared/exit-codes.ts";
import { versionInfo } from "../../shared/version.ts";
import type { Context } from "../context.ts";
import { exportCommand, exportHelp, importCommand, importHelp } from "./app-list.ts";
import { info, infoHelp, readme, readmeHelp, releases, releasesHelp } from "./apps.ts";
import { installCommand, installHelp, listCommand, listHelp, removeCommand, removeHelp } from "./install.ts";
import { type Io, type Outcome, print, usage } from "./output.ts";
import { sandboxCommand, sandboxHelp } from "./sandbox.ts";
import { adoptCommand, adoptHelp, scanCommand, scanHelp } from "./scan.ts";
import { search, searchHelp } from "./search.ts";
import { setupCommand, setupHelp } from "./self.ts";
import { scheduledCommand, settingsCommand, settingsHelp } from "./settings.ts";
import {
  cleanCommand,
  cleanHelp,
  modeCommand,
  modeHelp,
  updateCommand,
  updateHelp,
  updatesCommand,
  versionCommand,
  versionHelp,
} from "./update.ts";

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
  install <app>   install an app (id, owner/repo or GitHub link)
  list            the installed apps (--updates: check now, list the updates)
  update [<id>]   install updates (--check: only look)
  version <id> <v>  switch to a version (--pin, --unpin)
  mode <id> <m>   update mode: auto, notify or manual
  sandbox <id> <on|off>  start an app without access to your files
  clean [<id>]    delete old versions to free their space (--dry-run)
  remove <id>     remove an app with its start menu entry
  scan            AppImages on disk that are not managed yet
  adopt <path>    take an AppImage on disk under management
  export [<file>] the installed apps as a list for another computer
  import <file>   install the apps of such a list
  settings        show or change the settings (set <key> <value>, unset <key>)
  setup           set Imageladen up from its AppImage, without opening the interface
  open [<file>]   start the service and open the interface (a file: offer to adopt it)
  serve           the service only

options (every command):
  --json      one JSON document on stdout
  --help      help for a command, with examples
  --version   print the version

exit codes: 0 success, 1 error, 2 wrong usage, 3 not found, 4 ambiguous, 5 network or GitHub rate limit`;

const openHelp = `usage: laden open [<file>] [--installed | --updates]

Starts the service and opens the interface in the browser; the service ends by itself a while after the
interface is closed. Started from its AppImage for the first time, Imageladen first sets itself up under
~/Applications/imageladen with a start menu entry, the command laden in ~/.local/bin and the daily update
check. A file is an AppImage to take under management: the interface opens with the adopt dialog.
--installed opens the installed apps, --updates the same after checking for updates now.

examples:
  laden open
  laden open ~/Downloads/Some-App-1.2.0-x86_64.AppImage`;

export const serveHelp = `usage: laden serve [--port <n>] [--token <t>] [--no-exit]

Starts only the service on 127.0.0.1 and prints the address of the interface, with the token it asks for.
--port is 47800 by default, 0 takes any free one; --token sets the token instead of a random one. The service
ends by itself a while after the interface is closed, unless --no-exit is given.

examples:
  laden serve
  laden serve --port 47900 --no-exit`;

const HELP: Record<string, string> = {
  search: searchHelp,
  info: infoHelp,
  readme: readmeHelp,
  releases: releasesHelp,
  install: installHelp,
  list: listHelp,
  remove: removeHelp,
  update: updateHelp,
  version: versionHelp,
  mode: modeHelp,
  sandbox: sandboxHelp,
  clean: cleanHelp,
  scan: scanHelp,
  adopt: adoptHelp,
  export: exportHelp,
  import: importHelp,
  settings: settingsHelp,
  setup: setupHelp,
  open: openHelp,
  serve: serveHelp,
};

type Values = ReturnType<typeof parseOptions>["values"];
type Call = { ctx: () => Context; io: Io; rest: string[]; values: Values };

const parseOptions = (args: string[]) =>
  parseArgs({
    args,
    allowPositionals: true,
    options: {
      help: { type: "boolean", short: "h" },
      json: { type: "boolean" },
      category: { type: "string" },
      sort: { type: "string" },
      established: { type: "boolean" },
      limit: { type: "string" },
      version: { type: "string" },
      asset: { type: "string" },
      "dry-run": { type: "boolean" },
      updates: { type: "boolean" },
      check: { type: "boolean" },
      scheduled: { type: "boolean" },
      pin: { type: "boolean" },
      unpin: { type: "boolean" },
      repo: { type: "string" },
      id: { type: "string" },
    },
  });

/** Each command with the options it reads */
const COMMANDS: Record<string, (call: Call) => Outcome | Promise<Outcome>> = {
  search: ({ ctx, rest, values }) =>
    rest.length === 0
      ? usage(`search needs a text\n\n${searchHelp}`)
      : search(ctx(), { text: rest, ...values }),
  info: ({ ctx, rest }) => info(ctx(), rest),
  readme: ({ ctx, rest }) => readme(ctx(), rest),
  releases: ({ ctx, rest }) => releases(ctx(), rest),
  install: ({ ctx, io, rest, values }) =>
    installCommand(ctx(), io, {
      ref: rest,
      version: values.version,
      asset: values.asset,
      dryRun: values["dry-run"],
    }),
  list: ({ ctx, values }) => (values.updates ? updatesCommand(ctx()) : listCommand(ctx())),
  update: ({ ctx, io, rest, values }) =>
    values.scheduled
      ? scheduledCommand(ctx())
      : updateCommand(ctx(), io, {
          ref: rest,
          check: values.check,
          dryRun: values["dry-run"],
          asset: values.asset,
        }),
  version: ({ ctx, io, rest, values }) =>
    versionCommand(ctx(), io, { ref: rest, pin: values.pin, unpin: values.unpin, asset: values.asset }),
  clean: ({ ctx, rest, values }) => cleanCommand(ctx(), { ref: rest, dryRun: values["dry-run"] }),
  mode: ({ ctx, rest }) => modeCommand(ctx(), { ref: rest }),
  sandbox: ({ ctx, rest }) => sandboxCommand(ctx(), { ref: rest }),
  scan: ({ ctx }) => scanCommand(ctx()),
  adopt: ({ ctx, io, rest, values }) =>
    adoptCommand(ctx(), io, {
      ref: rest,
      repo: values.repo,
      id: values.id,
      version: values.version,
      dryRun: values["dry-run"],
    }),
  export: ({ ctx, io, rest }) => exportCommand(ctx(), io, { ref: rest }),
  import: ({ ctx, io, rest, values }) => importCommand(ctx(), io, { ref: rest, dryRun: values["dry-run"] }),
  settings: ({ ctx, rest }) => settingsCommand(ctx(), { ref: rest }),
  setup: ({ ctx }) => setupCommand(ctx()),
  remove: ({ ctx, rest, values }) => removeCommand(ctx(), { ref: rest, dryRun: values["dry-run"] }),
};

export type CliDeps = { io: Io; context: () => Context };

/** A command is about how things are now: GitHub's answers of the minutes before are asked for again */
const fromNow =
  (context: () => Context, startedAt = Date.now()) =>
  (): Context => {
    const ctx = context();
    return { ...ctx, github: { ...ctx.github, startedAt } };
  };

export async function runCli(argv: string[], { io, context }: CliDeps): Promise<ExitCode> {
  // `laden --version` prints the version; after a command, `--version v` names a release (install)
  if (
    argv.length <= 2 &&
    argv.includes("--version") &&
    argv.every((arg) => arg === "--version" || arg === "--json")
  ) {
    io.out(argv.includes("--json") ? JSON.stringify(versionInfo) : versionInfo.version);
    return EXIT.ok;
  }
  const parsed = (() => {
    try {
      return parseOptions(argv);
    } catch (error) {
      return (error as Error).message;
    }
  })();
  if (typeof parsed === "string") return print(io, argv.includes("--json"), usage(parsed));
  const { values, positionals } = parsed;
  const [command, ...rest] = positionals;
  const json = values.json === true;
  if (command === undefined || (values.help && !HELP[command])) {
    io.out(USAGE);
    return command === undefined && !values.help ? EXIT.usage : EXIT.ok;
  }
  if (values.help) {
    io.out(HELP[command] ?? USAGE);
    return EXIT.ok;
  }
  // Own keys only: `constructor` or `toString` are no commands
  const run = Object.hasOwn(COMMANDS, command) ? COMMANDS[command] : undefined;
  return print(
    io,
    json,
    run ? await run({ ctx: fromNow(context), io, rest, values }) : usage(`unknown command: ${command}`),
  );
}
