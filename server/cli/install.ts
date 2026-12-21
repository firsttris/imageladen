import {
  type InstalledApp,
  installedAppSchema,
  newerVersion,
  pinnedVersion,
} from "../../shared/installed.ts";
import { ensureCatalog } from "../catalog/index.ts";
import type { Context } from "../context.ts";
import { filesOf, install, type Plan, planInstall, remove } from "../installer/index.ts";
import { listInstalled } from "../registry/index.ts";
import { fromFailure, isFailure, progressPrinter } from "./failure.ts";
import { type Io, type Outcome, success, usage } from "./output.ts";

export const installHelp = `usage: laden install <id|owner/repo|github-url> [--version v] [--asset name] [--dry-run] [--json]

Installs the newest release with an AppImage for this machine into ~/Applications/<id>/ and adds it to the
start menu. Progress goes to stderr. When a release has several matching files, the command ends with exit
code 4 and lists them; pick one with --asset. An app adopted without a repository whose file is one of the
repository's releases (same SHA-256) is updated instead of installed a second time.

examples:
  laden install bruno
  laden install usebruno/bruno --version v2.3.0 --json
  laden install bambustudio --asset BambuStudio_ubuntu24.04-v02.09.02.65.AppImage`;

export const listHelp = `usage: laden list [--updates] [--json]

Lists the installed apps with their active version, a newer version the last check found, and the pin.
--updates checks GitHub now and lists only the apps with a newer version.

examples:
  laden list
  laden list --updates --json`;

export const removeHelp = `usage: laden remove <id> [--dry-run] [--json]

Removes an app: every version on disk, the start menu entry and the icon.

examples:
  laden remove bruno
  laden remove bruno --dry-run --json`;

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
      ...(plan.recognised ? { recognised: plan.recognised } : {}),
    };
    return success(
      json,
      `${recognisedLine(plan)}would install ${plan.name} ${plan.release.tag} (${plan.asset.name}) to ${plan.file}`,
    );
  }
  const result = await install(ctx, plan, { ...args, onProgress: progressPrinter(io) });
  if (isFailure(result)) return fromFailure(result);
  return success(
    { ...installedAppSchema.parse(result), ...(plan.recognised ? { recognised: plan.recognised } : {}) },
    `${recognisedLine(plan)}${result.name} ${result.activeVersion} installed: ${result.desktopFile}`,
  );
}

/** What a recognised local app means for this install (PLAN.md, "Recognising an AppImage by its digest") */
const recognisedLine = ({ recognised: r, repo }: Plan) =>
  r
    ? `the installed ${r.app} ${r.version} is ${repo} ${r.tag} (${r.asset}, same SHA-256): updating it${r.id !== r.app ? ` as ${r.id}` : ""} instead of installing it twice\n`
    : "";

const line = (app: InstalledApp) => {
  const newer = newerVersion(app);
  const pinned = pinnedVersion(app);
  const notes = [newer ? `→ ${newer}` : "", pinned ? `pinned to ${pinned}` : ""].filter(Boolean).join(", ");
  return `${app.id.padEnd(28)} ${app.activeVersion.padEnd(16)} ${app.repo}${notes ? `  (${notes})` : ""}`;
};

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
