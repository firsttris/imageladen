import { EXIT, type ExitCode } from "../../shared/exit-codes.ts";
import { type InstalledApp, installedAppSchema, type Progress } from "../../shared/installed.ts";
import { ensureCatalog } from "../catalog/index.ts";
import type { Context } from "../context.ts";
import { type Failure, filesOf, install, planInstall, remove } from "../installer/index.ts";
import { listInstalled } from "../registry/index.ts";
import { failure, type Io, type Outcome, success, usage } from "./output.ts";

export const installHelp = `usage: laden install <id|owner/repo|github-url> [--version v] [--asset name] [--dry-run] [--json]

Installs the newest release with an AppImage for this machine into ~/Applications/<id>/ and adds it to the
start menu. Progress goes to stderr. When a release has several matching files, the command ends with exit
code 4 and lists them; pick one with --asset.

examples:
  laden install bruno
  laden install usebruno/bruno --version v2.3.0 --json
  laden install bambustudio --asset BambuStudio_ubuntu24.04-v02.09.02.65.AppImage`;

export const listHelp = `usage: laden list [--json]

Lists the installed apps with their active version.`;

export const removeHelp = `usage: laden remove <id> [--dry-run] [--json]

Removes an app: every version on disk, the start menu entry and the icon.

examples:
  laden remove bruno
  laden remove bruno --dry-run --json`;

/** Exit codes for the installer's error codes (PLAN.md, "Rules that make it usable for agents") */
const EXIT_OF: Record<string, ExitCode> = {
  not_found: EXIT.notFound,
  not_installed: EXIT.notFound,
  version_not_found: EXIT.notFound,
  no_release: EXIT.notFound,
  no_matching_asset: EXIT.notFound,
  ambiguous_asset: EXIT.ambiguous,
  rate_limited: EXIT.network,
  github_unavailable: EXIT.network,
  download_interrupted: EXIT.network,
};

const MESSAGES: Record<string, (params: Record<string, string | number>) => string> = {
  not_found: (p) => `no app with id or repository ${p.app}`,
  not_installed: (p) => `${p.app} is not installed`,
  version_not_found: (p) => `no release ${p.version}`,
  no_release: (p) => `${p.repo} has no release`,
  no_matching_asset: (p) => `release ${p.version} has no AppImage for ${p.arch}`,
  ambiguous_asset: (p) =>
    `release ${p.version} has several AppImages for this machine; choose one with --asset`,
  rate_limited: (p) =>
    `GitHub rate limit reached${p.reset ? ` until ${p.reset}` : ""}; set IMAGELADEN_GITHUB_TOKEN`,
  github_unavailable: () => "GitHub cannot be reached",
  download_interrupted: (p) =>
    `download interrupted after ${p.received} bytes (${p.reason}); run the command again to resume`,
  checksum_mismatch: (p) =>
    `checksum mismatch: expected ${p.expected}, got ${p.actual}; the file was deleted`,
  disk_full: () => "the disk is full",
  busy: (p) => `${p.app} is being changed by another process`,
};

const fromFailure = (result: Failure): Outcome => {
  const params = result.params ?? {};
  const message = MESSAGES[result.code]?.(params) ?? result.code;
  const list = result.candidates ? `\n${result.candidates.map((name) => `  ${name}`).join("\n")}` : "";
  return failure(result.code, EXIT_OF[result.code] ?? EXIT.error, `${message}${list}`, {
    ...params,
    ...(result.candidates ? { candidates: result.candidates } : {}),
  });
};

const isFailure = (value: object): value is Failure => "ok" in value && value.ok === false;

/** Progress on stderr, at most one line per tenth of the download */
function progressPrinter(io: Io): (progress: Progress) => void {
  const shown = new Set<number>();
  return (progress) => {
    if (progress.phase === "download" && progress.total) {
      const tenth = Math.floor((progress.received / progress.total) * 10);
      if (shown.has(tenth)) return;
      shown.add(tenth);
      io.err(`downloading ${Math.round((progress.received / progress.total) * 100)} %`);
    } else if (progress.phase === "setup") io.err(`setting up: ${progress.step}`);
  };
}

export type InstallArgs = { ref: string[]; version?: string; asset?: string; dryRun?: boolean };

export async function installCommand(ctx: Context, io: Io, args: InstallArgs): Promise<Outcome> {
  if (args.ref.length !== 1 || !args.ref[0]) return usage(`needs exactly one app\n\n${installHelp}`);
  await ensureCatalog(ctx.catalog).catch(() => undefined);
  const plan = await planInstall(ctx, args.ref[0], args);
  if (isFailure(plan)) return fromFailure(plan);
  if (args.dryRun) {
    const json = {
      dryRun: true,
      id: plan.id,
      repo: plan.repo,
      version: plan.release.tag,
      asset: plan.asset.name,
      size: plan.asset.size,
      file: plan.file,
    };
    return success(
      json,
      `would install ${plan.name} ${plan.release.tag} (${plan.asset.name}) to ${plan.file}`,
    );
  }
  const result = await install(ctx, plan, { ...args, onProgress: progressPrinter(io) });
  if (isFailure(result)) return fromFailure(result);
  return success(
    installedAppSchema.parse(result),
    `${result.name} ${result.activeVersion} installed: ${result.desktopFile}`,
  );
}

const line = (app: InstalledApp) => `${app.id.padEnd(28)} ${app.activeVersion.padEnd(16)} ${app.repo}`;

export function listCommand(ctx: Context): Outcome {
  const apps = listInstalled(ctx.db);
  return success(apps, apps.length > 0 ? apps.map(line).join("\n") : "no apps installed");
}

export function removeCommand(ctx: Context, args: { ref: string[]; dryRun?: boolean }): Outcome {
  const [id] = args.ref;
  if (args.ref.length !== 1 || !id) return usage(`needs exactly one app\n\n${removeHelp}`);
  if (args.dryRun) {
    const app = listInstalled(ctx.db).find((item) => item.id === id);
    if (!app) return fromFailure({ ok: false, code: "not_installed", params: { app: id } });
    return success({ dryRun: true, id, files: filesOf(app) }, `would delete:\n${filesOf(app).join("\n")}`);
  }
  const result = remove(ctx, id);
  return isFailure(result)
    ? fromFailure(result)
    : success(installedAppSchema.parse(result), `${result.name} removed`);
}
