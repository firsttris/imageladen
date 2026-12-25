import { existsSync } from "node:fs";
import { join } from "node:path";
import type { InstalledApp } from "../../shared/installed.ts";
import { SELF, selfTag } from "../../shared/self.ts";
import type { Context } from "../context.ts";
import { type Failure, versionFile } from "../installer/index.ts";
import { getInstalled } from "../registry/index.ts";
import { adopt } from "../scanner/adopt.ts";
import { installTimer, ownAppImage, type TimerResult, timerInstalled } from "../timer/index.ts";
import { followSelf, ownLink, timerCommand } from "../timer/link.ts";

/**
 * The first start (PLAN.md, "First start and system integration"): the AppImage the user started takes its
 * place under ~/Applications/imageladen like an adopted app, with its own start menu entry (whose actions and
 * file type come from the AppImage), the `laden` link and the timer. From then on it updates itself from its
 * releases like every other app. Once it is set up, starting any copy of it changes nothing.
 */

export type SelfSetUp =
  | { state: "managed"; app: InstalledApp }
  | { state: "set_up"; app: InstalledApp; timer?: TimerResult }
  | Failure;

export async function setUpSelf(ctx: Context, image: string, version: string): Promise<SelfSetUp> {
  const installed = getInstalled(ctx.db, SELF.id);
  if (installed) return { state: "managed", app: installed };
  const tag = selfTag(version);
  const file = join(ctx.paths.applications, SELF.id, versionFile(tag));
  const app = await adopt(ctx, {
    path: image,
    target: file,
    id: SELF.id,
    name: SELF.name,
    repo: SELF.repo,
    source: "github",
    category: SELF.category,
    version: tag,
  }).catch((error: NodeJS.ErrnoException) => {
    if (error.code === "ENOENT" && !existsSync(image)) return racedSetUp(ctx);
    throw error;
  });
  if ("state" in app) return app;
  // Another start of the same AppImage may have got there first
  if ("ok" in app) return app.code === "not_found" || getInstalled(ctx.db, SELF.id) ? racedSetUp(ctx) : app;
  followSelf(ctx, app);
  // Only on the first start: a daily check switched off later stays off
  // The link when it is ours; else the installed file, never the started one, which has just been moved away
  const timer = timerInstalled(ctx)
    ? undefined
    : installTimer(ctx, ownLink(ctx) ? timerCommand(ctx) : [file]);
  return { state: "set_up", app, ...(timer ? { timer } : {}) };
}

/** Another start of the same AppImage got there first: it is set up already, or is being set up right now */
function racedSetUp(ctx: Context): SelfSetUp {
  const installed = getInstalled(ctx.db, SELF.id);
  return installed
    ? { state: "managed", app: installed }
    : { ok: false, code: "busy", params: { app: SELF.id } };
}

/** The AppImage this program runs from, when it is its own and still on disk */
export function ownImage(
  env: Record<string, string | undefined>,
  exec = process.execPath,
): string | undefined {
  const image = ownAppImage(env, exec);
  return image && existsSync(image) ? image : undefined;
}
