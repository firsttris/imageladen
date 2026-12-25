import { chmodSync, mkdirSync, rmSync } from "node:fs";
import { join } from "node:path";
import type { Category } from "../../shared/catalog.ts";
import type { Progress } from "../../shared/installed.ts";
import type { Context } from "../context.ts";
import { keep } from "../files.ts";
import { desktopFileOf } from "../paths.ts";
import { getInstalled } from "../registry/index.ts";
import { extract } from "./extract.ts";
import { type Integration, iconFilesOf, integrate } from "./integrate.ts";
import { embeddedName } from "./name.ts";
import { launcherOf, removeLauncher, writeLauncher } from "./sandbox/index.ts";

export type SetUp = {
  id: string;
  name: string;
  category: Category;
  version: string;
  file: string;
  /** Restricted or not; without it, as before */
  sandbox?: boolean;
};

/** What was written for an app, and the name the AppImage's own entry gives it */
export type Done = { integration: Integration; entryName: string | undefined };

/**
 * Extracts the entry and icon of a file on disk, writes them in place of the app's previous ones, and records that
 * with `record`. When any of it fails (a full disk), the entry and the icons are put back as they were, so the app
 * still starts the version its record names.
 */
export async function setUp<T>(
  ctx: Context,
  target: SetUp,
  onProgress: (progress: Progress) => void,
  record: (done: Done) => T,
): Promise<T> {
  onProgress({ phase: "setup", app: target.id, step: "extract" });
  chmodSync(target.file, 0o755);
  const workDir = join(ctx.paths.data, "tmp");
  mkdirSync(workDir, { recursive: true });
  const extracted = await extract(target.file, workDir);
  onProgress({ phase: "setup", app: target.id, step: "integrate" });
  const { paths } = ctx;
  const installed = getInstalled(ctx.db, target.id);
  const previousIcons = installed?.iconFiles ?? [];
  const before = keep([
    desktopFileOf(paths, target.id),
    launcherOf(paths, target.id),
    ...previousIcons,
    ...iconFilesOf(paths, target.id, extracted),
  ]);
  try {
    // A restricted app stays restricted in every version
    const sandbox = target.sandbox ?? installed?.sandbox ?? false;
    const start = sandbox ? writeLauncher(paths, target) : undefined;
    const integration = integrate({ paths, ...target, start, extracted });
    if (!sandbox) removeLauncher(paths, target.id);
    const result = record({ integration, entryName: embeddedName(extracted.desktop) });
    for (const icon of previousIcons)
      if (!integration.iconFiles.includes(icon)) rmSync(icon, { force: true });
    return result;
  } catch (error) {
    before.putBack();
    throw error;
  } finally {
    before.forget();
  }
}
