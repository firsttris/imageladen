import { rmSync } from "node:fs";
import { join } from "node:path";
import type { InstalledApp, Progress } from "../../shared/installed.ts";
import { getEntry } from "../catalog/index.ts";
import type { Context } from "../context.ts";
import { attachRepo, getInstalled, recordActivation } from "../registry/index.ts";
import { diskFull, type Failure, fail } from "./index.ts";
import { acquireLock } from "./lock.ts";
import type { Recognised } from "./recognise.ts";
import { moveSandbox } from "./sandbox/index.ts";
import { setUp } from "./set-up.ts";

/**
 * Takes a local app under the repository its file was recognised in (PLAN.md, "Recognising an AppImage by its
 * digest"). When it becomes a catalog app its id changes, so its entry and icon are written again under the new
 * one; the install that follows then updates it like any app.
 */
export async function attach(
  ctx: Context,
  recognised: Recognised,
  onProgress: (progress: Progress) => void = () => {},
): Promise<InstalledApp | Failure> {
  const ids = [...new Set([recognised.app, recognised.id])];
  const locks = ids.map((id) => acquireLock(join(ctx.paths.data, "locks"), id));
  try {
    const busy = ids.find((_, index) => !locks[index]);
    if (busy) return fail("busy", { app: busy });
    const app = getInstalled(ctx.db, recognised.app);
    if (app?.repo !== "" || !app.versions.some((item) => item.version === recognised.version))
      return fail("not_installed", { app: recognised.app });
    const attached = () => attachRepo(ctx.db, { ...recognised, from: recognised.app });
    const active = app.versions.find((item) => item.version === app.activeVersion);
    if (recognised.app === recognised.id || !active) return attached();
    return await moveApp(ctx, app, recognised, active, attached, onProgress);
  } catch (error) {
    return diskFull(error);
  } finally {
    for (const lock of locks) lock?.release();
  }
}

/** Gives an app its new id: sandbox, entry and icon under the new one, then the record; all of it or nothing */
async function moveApp(
  ctx: Context,
  app: InstalledApp,
  { id, name }: Recognised,
  { file, version }: InstalledApp["versions"][number],
  attached: () => InstalledApp,
  onProgress: (progress: Progress) => void,
): Promise<InstalledApp> {
  const category = getEntry(ctx.db, id)?.category ?? "other";
  const moved = moveSandbox(ctx.paths, app.id, id);
  try {
    const target = { id, name, category, version, file, sandbox: app.sandbox };
    const result = await setUp(ctx, target, onProgress, ({ integration }) =>
      ctx.db.transaction(() => recordActivation(ctx.db, id, attached().activeVersion, integration)),
    );
    for (const old of [app.desktopFile, ...app.iconFiles]) rmSync(old, { force: true });
    return result;
  } catch (error) {
    if (moved) moveSandbox(ctx.paths, id, app.id);
    throw error;
  }
}
