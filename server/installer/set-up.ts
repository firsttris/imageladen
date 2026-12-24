import { chmodSync, mkdirSync } from "node:fs";
import { join } from "node:path";
import type { Category } from "../../shared/catalog.ts";
import type { Progress } from "../../shared/installed.ts";
import type { Context } from "../context.ts";
import { getInstalled } from "../registry/index.ts";
import { extract } from "./extract.ts";
import { integrate } from "./integrate.ts";
import { embeddedName } from "./name.ts";
import { removeLauncher, writeLauncher } from "./sandbox/index.ts";

export type SetUp = {
  id: string;
  name: string;
  category: Category;
  version: string;
  file: string /** Restricted or not; without it, as before */;
  sandbox?: boolean;
};

/**
 * Extracts the entry and icon of a file on disk and writes them, replacing the app's previous icons; also answers
 * the name the AppImage's own entry gives
 */
export async function setUp(ctx: Context, target: SetUp, onProgress: (progress: Progress) => void) {
  onProgress({ phase: "setup", app: target.id, step: "extract" });
  chmodSync(target.file, 0o755);
  const workDir = join(ctx.paths.data, "tmp");
  mkdirSync(workDir, { recursive: true });
  const extracted = await extract(target.file, workDir);
  onProgress({ phase: "setup", app: target.id, step: "integrate" });
  const installed = getInstalled(ctx.db, target.id);
  const { paths } = ctx;
  // A restricted app stays restricted in every version
  const sandbox = target.sandbox ?? installed?.sandbox ?? false;
  const start = sandbox ? writeLauncher(paths, target) : undefined;
  const integration = integrate({ paths, ...target, start, extracted }, installed?.iconFiles);
  if (!sandbox) removeLauncher(paths, target.id);
  return { integration, entryName: embeddedName(extracted.desktop) };
}
