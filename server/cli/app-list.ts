import { readFileSync, writeFileSync } from "node:fs";
import { type AppList, appListSchema, type ListedApp } from "../../shared/app-list.ts";
import { ensureCatalog } from "../catalog/index.ts";
import type { Context } from "../context.ts";
import type { Failure } from "../installer/index.ts";
import { listInstalled } from "../registry/index.ts";
import { appListOf, installListed, planListed, presentApp } from "../transfer/index.ts";
import { EXIT_OF, failureMessage, isFailure, progressPrinter } from "./failure.ts";
import { failure, type Io, type Outcome, success, usage } from "./output.ts";

export const exportHelp = `usage: laden export [<file>] [--json]

Writes the installed apps as a list (JSON), to install the same ones on another computer with laden import:
each with its repository, update mode and pin. Without a file the list goes to stdout. Apps without a known
repository cannot be listed; they are named on stderr.

examples:
  laden export my-apps.json
  laden export | ssh other-computer 'cat > my-apps.json'`;

export const importHelp = `usage: laden import <file> [--dry-run] [--json]

Installs the apps of a list written by laden export that are not installed yet, with their update mode; a
pinned app gets the version it was pinned to. One that fails does not stop the others: the command then ends
with the exit code of the first failure. Run it again to continue.

examples:
  laden import my-apps.json --dry-run
  laden import my-apps.json`;

export function exportCommand(ctx: Context, io: Io, args: { ref: string[] }): Outcome {
  if (args.ref.length > 1) return usage(`takes at most one file\n\n${exportHelp}`);
  const { list, left } = appListOf(listInstalled(ctx.db));
  if (left.length > 0) io.err(`not listed, no repository is known: ${left.join(", ")}`);
  const [file] = args.ref;
  const text = JSON.stringify(list, null, 2);
  if (!file) return success(list, text);
  try {
    writeFileSync(file, `${text}\n`);
  } catch (error) {
    return usage(`cannot write ${file}: ${(error as Error).message}`);
  }
  return success({ file, apps: list.apps.length, left }, `${list.apps.length} apps written to ${file}`);
}

/** The list in a file, or why it is none */
function readList(file: string): AppList | string {
  try {
    const parsed = appListSchema.safeParse(JSON.parse(readFileSync(file, "utf8")));
    return parsed.success ? parsed.data : `${file} is no list of apps written by laden export`;
  } catch (error) {
    return `cannot read ${file}: ${(error as Error).message}`;
  }
}

type Result = { app: ListedApp; status: "installed" | "present" | "planned"; version: string } | Refused;
type Refused = { app: ListedApp; status: "failed"; error: Failure };

async function importOne(ctx: Context, io: Io, app: ListedApp, dryRun: boolean): Promise<Result> {
  const present = presentApp(ctx, app);
  if (present) return { app, status: "present", version: present.activeVersion };
  const plan = await planListed(ctx, app);
  if (isFailure(plan)) return { app, status: "failed", error: plan };
  if (dryRun) return { app, status: "planned", version: plan.release.tag };
  io.err(`${plan.name} ${plan.release.tag}`);
  const result = await installListed(ctx, app, plan, { onProgress: progressPrinter(io) });
  return isFailure(result)
    ? { app, status: "failed", error: result }
    : { app, status: "installed", version: result.activeVersion };
}

const LABEL = { installed: "installed", present: "already there", planned: "would be installed" };

const line = (result: Result) =>
  `${result.app.id.padEnd(28)} ${
    result.status === "failed"
      ? `failed: ${failureMessage(result.error)}`
      : `${result.version.padEnd(16)} ${LABEL[result.status]}`
  }`;

const resultJson = (result: Result) => ({
  app: result.app.id,
  status: result.status,
  ...(result.status === "failed"
    ? { error: { code: result.error.code, ...result.error.params } }
    : { version: result.version }),
});

export async function importCommand(
  ctx: Context,
  io: Io,
  args: { ref: string[]; dryRun?: boolean },
): Promise<Outcome> {
  const [file] = args.ref;
  if (args.ref.length !== 1 || !file) return usage(`needs exactly one file\n\n${importHelp}`);
  const list = readList(file);
  if (typeof list === "string") return usage(list);
  await ensureCatalog(ctx.catalog).catch(() => undefined);
  const results: Result[] = [];
  // One after the other: the progress on stderr stays readable
  for (const app of list.apps) results.push(await importOne(ctx, io, app, args.dryRun === true));
  const text = results.map(line).join("\n") || "the list is empty";
  const apps = results.map(resultJson);
  const failed = results.filter((result) => result.status === "failed");
  const [first] = failed;
  if (!first) return success({ apps }, text);
  const exit = EXIT_OF[first.error.code] ?? 1;
  return failure(first.error.code, exit, `${failed.length} of ${results.length} failed\n${text}`, { apps });
}
