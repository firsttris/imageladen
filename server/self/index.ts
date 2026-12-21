import { copyFileSync, existsSync, mkdirSync, renameSync, rmSync } from "node:fs";
import { dirname, join } from "node:path";
import type { InstalledApp } from "../../shared/installed.ts";
import { SELF, selfTag } from "../../shared/self.ts";
import type { Context } from "../context.ts";
import { type Failure, versionFile } from "../installer/index.ts";
import { canonical } from "../paths.ts";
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

const gone = (error: unknown) => (error as NodeJS.ErrnoException).code === "ENOENT";

/**
 * Moves the file, or copies it where it cannot be moved (another file system, a read-only medium). False when the
 * file is gone: another start of the same AppImage has just moved it.
 */
function place(from: string, to: string): boolean {
  mkdirSync(dirname(to), { recursive: true });
  try {
    renameSync(from, to);
    return true;
  } catch (error) {
    if (gone(error)) return false;
    try {
      copyFileSync(from, to);
    } catch (copyError) {
      if (gone(copyError)) return false;
      throw copyError;
    }
    try {
      rmSync(from);
    } catch {
      // A copy on a read-only medium stays where it is; the installed one is the one that counts
    }
    return true;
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
  // The same file under another name (/var/home and /home on Fedora Atomic) is already in its place
  const moved = canonical(image) !== canonical(file);
  if (moved && !place(image, file)) return racedSetUp(ctx);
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
    if (moved) undoPlace(image, file);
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
