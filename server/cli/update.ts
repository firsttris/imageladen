import { EXIT } from "../../shared/exit-codes.ts";
import {
  type InstalledApp,
  installedAppSchema,
  oldVersions,
  type UpdateStatus,
  updateModes,
} from "../../shared/installed.ts";
import type { Context } from "../context.ts";
import { getInstalled, listInstalled, setMode } from "../registry/index.ts";
import {
  checkUpdates,
  dropOldVersions,
  planUpdate,
  switchVersion,
  type Updated,
  update,
} from "../updater/index.ts";
import { EXIT_OF, failureMessage, fromFailure, isFailure, MESSAGES, progressPrinter } from "./failure.ts";
import { type Io, type Outcome, success, usage } from "./output.ts";

export const updateHelp = `usage: laden update [<id>] [--asset name] [--check] [--dry-run] [--json]

Installs the newest version of one app, or of every app with an update. The new version goes next to the
running one and the start menu entry switches to it; the previous version stays on disk. Pinned apps are
left alone; naming a pinned app ends with the error "pinned".
When the release has several AppImages for this machine, the one like the installed file is taken, or the one
chosen before; otherwise the update ends with "ambiguous_asset" and the files. --asset names the file, and
later updates take the same kind of file.
--check only looks for updates, --dry-run shows what would be installed. --scheduled is what the daily timer
runs: every app by its update mode (auto installs, notify only tells), with a desktop notification.

examples:
  laden update
  laden update bruno --dry-run --json
  laden update eglantine --asset eglantine_v1.2.0_linux-x86_64-pgo.AppImage
  laden update --check`;

export const versionHelp = `usage: laden version <id> <version> [--pin | --unpin] [--asset name] [--json]

Switches an app to a version: from disk when it is still there, else downloaded again. --pin keeps the app on
it (updates leave it alone), --unpin lets updates in again. Without either, a pinned app stays pinned to the
version it switches to.

examples:
  laden version bruno v2.2.0 --pin
  laden version bruno v2.2.0 --unpin`;

export const modeHelp = `usage: laden mode <id> <auto|notify|manual> [--json]

Sets what the daily update check does with an app: auto installs updates, notify only tells, manual does
nothing until you update it yourself.

examples:
  laden mode bruno notify`;

export const cleanHelp = `usage: laden clean [<id>] [--dry-run] [--json]

Deletes the versions besides the active and the pinned one, of one app or of all, to free their space. After an
update the previous version otherwise stays on disk, so that going back takes a second; it can still be
downloaded again. Apps without a known repository keep their versions.

examples:
  laden clean --dry-run
  laden clean bruno --json`;

const statusLine = (status: UpdateStatus) =>
  `${status.app.padEnd(28)} ${status.current} → ${status.latest}${status.pinned ? " (pinned)" : ""}`;

const reasonOf = ({ app, error = "" }: UpdateStatus) =>
  error === "not_found" ? "the repository is gone from GitHub" : (MESSAGES[error]?.({ app }) ?? error);

const uncheckedLine = (status: UpdateStatus) => `${status.app.padEnd(28)} check failed: ${reasonOf(status)}`;

/**
 * The outcome, unless GitHub could not be asked: an error then, as nobody knows whether these apps are up to date. A
 * repository that is gone is only named, as it would otherwise fail every run from now on
 */
function checked(
  statuses: UpdateStatus[],
  outcome: Outcome & { ok: true },
  details: Record<string, unknown>,
): Outcome {
  const offline = statuses.some((status) => EXIT_OF[status.error ?? ""] === EXIT.network);
  if (!offline) return outcome;
  const unchecked = statuses.filter((status) => status.error);
  return {
    ok: false,
    code: "check_failed",
    exit: EXIT.network,
    message: outcome.text,
    details: { ...details, unchecked },
  };
}

/** `laden list --updates`: checks now and lists the apps with a newer version */
export async function updatesCommand(ctx: Context): Promise<Outcome> {
  const found = (await checkUpdates(ctx)).filter((status) => status.latest !== null || status.error);
  const text = found.map((status) => (status.error ? uncheckedLine(status) : statusLine(status))).join("\n");
  return success(found, text || "everything is up to date");
}

const updatedJson = (result: Updated) => ({
  app: installedAppSchema.parse(result.app),
  from: result.from,
  to: result.to,
  removed: result.removed,
});

const updatedText = (result: Updated) =>
  result.to === null
    ? `${result.app.name} ${result.from} is up to date`
    : `${result.app.name} ${result.from} → ${result.to}`;

export type UpdateArgs = { ref: string[]; check?: boolean; dryRun?: boolean; asset?: string };

export async function updateCommand(ctx: Context, io: Io, args: UpdateArgs): Promise<Outcome> {
  if (args.ref.length > 1) return usage(`names at most one app\n\n${updateHelp}`);
  const [id] = args.ref;
  if (args.asset !== undefined && id === undefined)
    return usage(`--asset needs the app it is for\n\n${updateHelp}`);
  if (id !== undefined && !getInstalled(ctx.db, id))
    return fromFailure({ ok: false, code: "not_installed", params: { app: id } });
  if (args.check) {
    const statuses = await checkUpdates(ctx, id ? { ids: [id] } : {});
    const text = statuses
      .map((status) =>
        status.error
          ? uncheckedLine(status)
          : status.latest
            ? statusLine(status)
            : `${status.app.padEnd(28)} ${status.current} · up to date`,
      )
      .join("\n");
    return checked(statuses, success(statuses, text), { updates: statuses });
  }
  if (id !== undefined) return updateOne(ctx, io, id, args);
  return updateAll(ctx, io, args.dryRun);
}

async function updateOne(ctx: Context, io: Io, id: string, args: UpdateArgs): Promise<Outcome> {
  const { asset } = args;
  if (args.dryRun) {
    const plan = await planUpdate(ctx, id, { asset });
    if (plan !== null && isFailure(plan)) return fromFailure(plan);
    const json = { dryRun: true, id, version: plan?.release.tag ?? null, asset: plan?.asset.name ?? null };
    return success(
      json,
      plan ? `would update ${id} to ${plan.release.tag} (${plan.asset.name})` : `${id} is up to date`,
    );
  }
  const result = await update(ctx, id, { asset, onProgress: progressPrinter(io) });
  return isFailure(result) ? fromFailure(result) : success(updatedJson(result), updatedText(result));
}

/** Every app with an update, pinned ones left out; one failing app does not stop the others */
async function updateAll(ctx: Context, io: Io, dryRun?: boolean): Promise<Outcome> {
  const statuses = await checkUpdates(ctx);
  const due = statuses.filter((status) => status.available && !status.error);
  const unchecked = statuses.filter((status) => status.error);
  if (dryRun)
    return checked(
      statuses,
      success(
        { dryRun: true, updates: due },
        [
          ...(due.length > 0 ? ["would update:", ...due.map(statusLine)] : []),
          ...unchecked.map(uncheckedLine),
        ].join("\n") || "everything is up to date",
      ),
      { dryRun: true, updates: due },
    );
  const results = [];
  for (const status of due) {
    io.err(`updating ${status.app}`);
    const result = await update(ctx, status.app, { onProgress: progressPrinter(io) });
    results.push(
      isFailure(result)
        ? {
            app: status.app,
            error: result.code,
            params: result.params,
            candidates: result.candidates,
            message: failureMessage(result),
          }
        : updatedJson(result),
    );
  }
  const failed = results.filter((result) => "error" in result);
  const text = [
    ...results.map((result) =>
      "error" in result
        ? `${result.app}: ${result.message}`
        : `${result.app.name} ${result.from} → ${result.to}`,
    ),
    ...unchecked.map(uncheckedLine),
  ].join("\n");
  if (failed.length > 0)
    return {
      ok: false,
      code: "update_failed",
      exit: EXIT.error,
      message: text,
      details: { results, unchecked },
    };
  return checked(statuses, success({ updated: results }, text || "everything is up to date"), {
    updated: results,
  });
}

export type VersionArgs = { ref: string[]; pin?: boolean; unpin?: boolean; asset?: string };

export async function versionCommand(ctx: Context, io: Io, args: VersionArgs): Promise<Outcome> {
  const [id, version] = args.ref;
  if (args.ref.length !== 2 || !id || !version) return usage(`needs an app and a version\n\n${versionHelp}`);
  if (args.pin && args.unpin) return usage(`--pin and --unpin exclude each other\n\n${versionHelp}`);
  const pin = args.pin ? true : args.unpin ? false : undefined;
  const result = await switchVersion(ctx, id, {
    version,
    pin,
    asset: args.asset,
    onProgress: progressPrinter(io),
  });
  if (isFailure(result)) return fromFailure(result);
  const pinned = result.app.versions.find((item) => item.pinned)?.version;
  return success(
    updatedJson(result),
    `${result.app.name} ${result.app.activeVersion} is active${pinned ? `, pinned to ${pinned}` : ""}`,
  );
}

export function modeCommand(ctx: Context, args: { ref: string[] }): Outcome {
  const [id, mode] = args.ref;
  if (args.ref.length !== 2 || !id || !mode) return usage(`needs an app and a mode\n\n${modeHelp}`);
  const known = updateModes.find((item) => item === mode);
  if (!known) return usage(`unknown mode ${mode}; one of ${updateModes.join(", ")}\n\n${modeHelp}`);
  if (!getInstalled(ctx.db, id))
    return fromFailure({ ok: false, code: "not_installed", params: { app: id } });
  const app: InstalledApp = setMode(ctx.db, id, known);
  return success(installedAppSchema.parse(app), `${app.name}: updates ${known}`);
}

const megabytes = (bytes: number) => `${Math.ceil(bytes / 1024 / 1024)} MB`;
const sizeOf = (versions: InstalledApp["versions"]) =>
  versions.reduce((sum, version) => sum + version.size, 0);

export function cleanCommand(ctx: Context, args: { ref: string[]; dryRun?: boolean }): Outcome {
  const [id] = args.ref;
  if (args.ref.length > 1) return usage(`names at most one app\n\n${cleanHelp}`);
  if (id !== undefined && !getInstalled(ctx.db, id))
    return fromFailure({ ok: false, code: "not_installed", params: { app: id } });
  const due = listInstalled(ctx.db)
    .filter((app) => (id === undefined || app.id === id) && oldVersions(app).length > 0)
    .map((app) => ({ app: app.id, old: oldVersions(app) }));
  if (args.dryRun) {
    const files = due.flatMap(({ old }) => old.map((version) => version.file));
    const freed = sizeOf(due.flatMap(({ old }) => old));
    const text =
      files.length > 0 ? `would delete (${megabytes(freed)}):\n${files.join("\n")}` : "nothing to delete";
    return success({ dryRun: true, removed: files, freed }, text);
  }
  const results = due.map(({ app }) => dropOldVersions(ctx, app));
  const failed = results.find(isFailure);
  if (failed) return fromFailure(failed);
  const done = results.flatMap((result) => (isFailure(result) ? [] : [result]));
  const removed = done.flatMap((result) => result.removed);
  const freed = done.reduce((sum, result) => sum + result.freed, 0);
  const text = removed.length > 0 ? `${removed.join("\n")}\n${megabytes(freed)} freed` : "nothing to delete";
  return success({ removed, freed }, text);
}
