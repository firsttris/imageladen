import { mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { SELF } from "../../shared/self.ts";
import type { Context } from "../context.ts";
import { getInstalled } from "../registry/index.ts";
import { readSettings } from "../settings/index.ts";

/**
 * The folder an app's files go to. An installed app keeps the folder it has, so changing the setting
 * `installFolder` moves nothing; a new app goes to `<installFolder>/<id>`. Imageladen itself always lives in
 * ~/Applications/imageladen, where its link and timer expect it.
 */
export function appFolder(ctx: Context, id: string): string {
  if (id === SELF.id) return join(ctx.paths.applications, SELF.id);
  const installed = getInstalled(ctx.db, id);
  const active = installed?.versions.find((version) => version.version === installed.activeVersion);
  const file = active?.file ?? installed?.versions[0]?.file;
  if (file) return dirname(file);
  return join(readSettings(ctx.db, ctx.paths.home).installFolder, id);
}

/** Creates an app's folder; false when it cannot be made (a file in the way, no permission, a read-only mount) */
export function makeFolder(folder: string): boolean {
  try {
    mkdirSync(folder, { recursive: true });
    return true;
  } catch {
    return false;
  }
}
