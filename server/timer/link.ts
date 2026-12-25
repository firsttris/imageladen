import { existsSync, lstatSync, mkdirSync, readFileSync, readlinkSync, rmSync, symlinkSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import type { InstalledApp } from "../../shared/installed.ts";
import { SELF } from "../../shared/self.ts";
import type { Context } from "../context.ts";
import { replaceFile } from "../files.ts";
import { canonical } from "../paths.ts";
import { windowClass, withWindowClass } from "../window.ts";
import { installTimer, selfCommand, timerInstalled } from "./index.ts";

/**
 * `~/.local/bin/laden`, a link to the active version of Imageladen itself: the command line on PATH and a
 * start path that stays the same across updates, so the timer's unit never points to a version cleanup
 * deleted. The name is taken only when it is free or already ours (PLAN.md, open decision on the name).
 */

export const linkPath = (ctx: Context) => join(ctx.paths.bin, SELF.command);

const selfFolder = (ctx: Context) => join(ctx.paths.applications, SELF.id);

/** What the link points to when it is ours; undefined when there is none or it belongs to something else */
function ownTarget(ctx: Context): string | undefined | null {
  try {
    if (!lstatSync(linkPath(ctx)).isSymbolicLink()) return null;
    const target = resolve(ctx.paths.bin, readlinkSync(linkPath(ctx)));
    // Compared with links resolved: the link may name /home/… where HOME is /var/home/… (Fedora Atomic)
    const folder = canonical(selfFolder(ctx));
    const parent = canonical(dirname(target));
    return parent === folder || parent.startsWith(`${folder}/`) ? target : null;
  } catch {
    return undefined;
  }
}

/** The link as the timer starts the program: only when it is ours */
export const ownLink = (ctx: Context) => (ownTarget(ctx) ? linkPath(ctx) : undefined);

/** What the timer runs: the link when it is ours, which survives updates, else this program as it runs now */
export const timerCommand = (ctx: Context) => {
  const link = ownLink(ctx);
  return link ? [link] : selfCommand(ctx.env);
};

/** Points the link to a file; false when the name belongs to something else */
export function linkSelf(ctx: Context, file: string): boolean {
  const target = ownTarget(ctx);
  if (target === null) return false;
  if (target === file) return true;
  mkdirSync(ctx.paths.bin, { recursive: true });
  rmSync(linkPath(ctx), { force: true });
  symlinkSync(file, linkPath(ctx));
  return true;
}

export function unlinkSelf(ctx: Context): void {
  if (ownTarget(ctx)) rmSync(linkPath(ctx), { force: true });
}

/**
 * After Imageladen itself was installed, updated or switched: the link follows the active version. Where the
 * name is taken, the timer's unit is written again with the new file instead.
 */
/**
 * The start menu entry names the window the interface opens in (server/window.ts), so the taskbar shows it under
 * Imageladen's icon; under Wayland that name is Chrome's, not the X11 class the AppImage's entry carries.
 */
function markWindow(desktopFile: string, env: Record<string, string | undefined>) {
  const name = windowClass(env);
  if (!name || !existsSync(desktopFile)) return;
  const entry = readFileSync(desktopFile, "utf8");
  const marked = withWindowClass(entry, name);
  if (marked !== entry) replaceFile(desktopFile, marked);
}

export function followSelf(ctx: Context, app: InstalledApp): void {
  if (app.id !== SELF.id) return;
  markWindow(app.desktopFile, ctx.env);
  const file = app.versions.find((version) => version.version === app.activeVersion)?.file;
  if (!file || linkSelf(ctx, file)) return;
  if (timerInstalled(ctx)) installTimer(ctx, [file]);
}
