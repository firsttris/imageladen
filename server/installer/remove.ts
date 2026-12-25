import { rmSync } from "node:fs";
import { dirname, join } from "node:path";
import type { InstalledApp } from "../../shared/installed.ts";
import { SELF } from "../../shared/self.ts";
import type { Context } from "../context.ts";
import { getInstalled, removeRecord } from "../registry/index.ts";
import { unlinkSelf } from "../timer/link.ts";
import { deltaPartOf } from "./delta/index.ts";
import { type Failure, fail } from "./index.ts";
import { refreshMenus } from "./integrate.ts";
import { acquireLock } from "./lock.ts";
import { dropEmptyFolder, dropParts } from "./parts.ts";
import { removeLauncher } from "./sandbox/index.ts";

/** The files a removal deletes: every version, the entry and the icons */
export const filesOf = (app: InstalledApp) => [
  ...app.versions.map((version) => version.file),
  app.desktopFile,
  ...app.iconFiles,
];

/** Removes an app: its files, its entry, its icons and its record. The app's folder goes when it is empty */
export function remove(ctx: Context, id: string): InstalledApp | Failure {
  const app = getInstalled(ctx.db, id);
  if (!app) return fail("not_installed", { app: id });
  const lock = acquireLock(join(ctx.paths.data, "locks"), id);
  if (!lock) return fail("busy", { app: id });
  try {
    const folders = new Set(app.versions.map((version) => dirname(version.file)));
    for (const file of filesOf(app)) rmSync(file, { force: true });
    for (const folder of folders) {
      rmSync(deltaPartOf(folder, id), { force: true });
      dropParts(folder);
      dropEmptyFolder(folder);
    }
    removeLauncher(ctx.paths, id);
    removeRecord(ctx.db, id);
    if (id === SELF.id) unlinkSelf(ctx);
    refreshMenus(ctx.paths);
    return app;
  } finally {
    lock.release();
  }
}
