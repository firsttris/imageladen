import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { basename, dirname, join } from "node:path";
import { SELF } from "../../shared/self.ts";
import type { Context } from "../context.ts";
import { desktopFileOf } from "../paths.ts";
import { changeDefaults, defaultsFor } from "./mimeapps.ts";

/**
 * Imageladen as the app that opens AppImage files (PLAN.md, "Opening `.AppImage` files"). Its desktop entry names
 * both types, which puts it under "Open with"; this makes it the first choice in the user's `mimeapps.list`. The
 * app chosen before stays behind it in the list, so switching off takes Imageladen out and that app is the
 * default again, with nothing stored besides.
 */

/** Both names shared-mime-info has had for AppImages (type 2 is an ISO 9660 image in the older name) */
export const APPIMAGE_TYPES = ["application/vnd.appimage", "application/x-iso9660-appimage"] as const;

const ownEntry = (ctx: Context) => basename(desktopFileOf(ctx.paths, SELF.id));

const configHome = (ctx: Context) => ctx.env.XDG_CONFIG_HOME || join(ctx.paths.home, ".config");

/**
 * The lists a desktop reads, first match wins: `<desktop>-mimeapps.list` for each name in XDG_CURRENT_DESKTOP,
 * then `mimeapps.list` (the specification's lookup in the user's config folder)
 */
function listFiles(ctx: Context): string[] {
  const desktops = (ctx.env.XDG_CURRENT_DESKTOP ?? "")
    .split(":")
    .map((name) => name.trim().toLowerCase())
    .filter(Boolean);
  return [...desktops.map((name) => `${name}-mimeapps.list`), "mimeapps.list"].map((file) =>
    join(configHome(ctx), file),
  );
}

const read = (file: string) => (existsSync(file) ? readFileSync(file, "utf8") : "");

/** The default for a type as the desktop sees it: the first entry in the first list that names the type */
const defaultOf = (ctx: Context, type: string): string | undefined =>
  listFiles(ctx)
    .map((file) => defaultsFor(read(file), type)[0])
    .find(Boolean);

const isSetUp = (ctx: Context) => existsSync(desktopFileOf(ctx.paths, SELF.id));

/**
 * Whether a double click on an AppImage opens Imageladen: it is the default for both types. Null without its start
 * menu entry, which the desktop would open
 */
export const opensAppImages = (ctx: Context): boolean | null =>
  isSetUp(ctx) ? APPIMAGE_TYPES.every((type) => defaultOf(ctx, type) === ownEntry(ctx)) : null;

export type HandlerResult =
  { ok: true } | { ok: false; code: "self_not_set_up" | "handler_failed"; output: string };

/** Writes a file through a temporary one beside it, so a reader never sees half of it */
function writeAtomically(file: string, text: string): void {
  mkdirSync(dirname(file), { recursive: true });
  const temporary = `${file}.imageladen-${process.pid}`;
  writeFileSync(temporary, text);
  renameSync(temporary, file);
}

/**
 * Makes Imageladen the first choice for AppImages, or takes it out of the lists again. On: in `mimeapps.list`, and
 * in each desktop's own list that names the types, as that one wins. Off: from every list.
 */
export function setOpensAppImages(ctx: Context, on: boolean): HandlerResult {
  const entry = ownEntry(ctx);
  if (on && !isSetUp(ctx))
    return { ok: false, code: "self_not_set_up", output: "Imageladen has no start menu entry yet" };
  const without = (entries: string[]) => entries.filter((candidate) => candidate !== entry);
  try {
    for (const file of listFiles(ctx)) {
      const text = read(file);
      const general = file.endsWith("/mimeapps.list");
      const names = APPIMAGE_TYPES.some((type) => defaultsFor(text, type).length > 0);
      // Off leaves a list alone that does not name Imageladen, so it is not rewritten for nothing
      if (!on && !APPIMAGE_TYPES.some((type) => defaultsFor(text, type).includes(entry))) continue;
      if (on && !general && !names) continue;
      const change = on ? (entries: string[]) => [entry, ...without(entries)] : without;
      const changed = changeDefaults(text, APPIMAGE_TYPES, change);
      if (changed !== text) writeAtomically(file, changed);
    }
  } catch (error) {
    return {
      ok: false,
      code: "handler_failed",
      output: error instanceof Error ? error.message : String(error),
    };
  }
  return { ok: true };
}
