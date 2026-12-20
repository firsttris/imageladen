import { copyFileSync, existsSync, mkdirSync, renameSync, rmSync } from "node:fs";
import { dirname, join } from "node:path";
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

/** Moves the file, or copies it where it cannot be moved (another file system, a read-only medium) */
function place(from: string, to: string): void {
  mkdirSync(dirname(to), { recursive: true });
  try {
    renameSync(from, to);
  } catch {
    copyFileSync(from, to);
    try {
      rmSync(from);
    } catch {
      // A copy on a read-only medium stays where it is; the installed one is the one that counts
    }
  }
}

/** Takes back a placing whose set-up failed, so the user finds the AppImage where they put it */
function undoPlace(from: string, to: string): void {
  if (!existsSync(to)) return;
  if (existsSync(from)) rmSync(to);
  else place(to, from);
}

export async function setUpSelf(ctx: Context, image: string, version: string): Promise<SelfSetUp> {
  const installed = getInstalled(ctx.db, SELF.id);
  if (installed) return { state: "managed", app: installed };
  const tag = selfTag(version);
  const file = join(ctx.paths.applications, SELF.id, versionFile(tag));
  if (image !== file) place(image, file);
  const app = await adopt(ctx, {
    path: file,
    id: SELF.id,
    name: SELF.name,
    repo: SELF.repo,
    source: "github",
    category: SELF.category,
    version: tag,
  });
  if ("ok" in app) {
    if (image !== file) undoPlace(image, file);
    return app;
  }
  followSelf(ctx, app);
  // Only on the first start: a daily check switched off later stays off
  // The link when it is ours; else the installed file, never the started one, which has just been moved away
  const timer = timerInstalled(ctx)
    ? undefined
    : installTimer(ctx, ownLink(ctx) ? timerCommand(ctx) : [file]);
  return { state: "set_up", app, ...(timer ? { timer } : {}) };
}

/** The AppImage this program runs from, when it is its own and still on disk */
export function ownImage(
  env: Record<string, string | undefined>,
  exec = process.execPath,
): string | undefined {
  const image = ownAppImage(env, exec);
  return image && existsSync(image) ? image : undefined;
}
