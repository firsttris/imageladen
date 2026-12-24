import { chmodSync, existsSync, mkdirSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import type { InstalledApp } from "../../../shared/installed.ts";
import type { Paths } from "../../paths.ts";
import type { Runner } from "../../system.ts";
import { launcherScript } from "./launcher.ts";

/**
 * Restricted apps (PLAN.md, "Restricted apps"): each has a folder with the script that starts it and the home folder
 * it sees. The home folder stays when the app is removed or let out again, as it holds the app's data.
 */
const folderOf = (paths: Paths, id: string) => join(paths.data, "sandbox", id);
const launcherOf = (paths: Paths, id: string) => join(folderOf(paths, id), "start");

export function writeLauncher(paths: Paths, app: { id: string; name: string; file: string }): string {
  const launcher = launcherOf(paths, app.id);
  mkdirSync(folderOf(paths, app.id), { recursive: true, mode: 0o700 });
  writeFileSync(launcher, launcherScript({ ...app, home: folderOf(paths, app.id) }));
  chmodSync(launcher, 0o755);
  return launcher;
}

export const removeLauncher = (paths: Paths, id: string): void =>
  rmSync(launcherOf(paths, id), { force: true });

/** Takes an app's own home folder along when its id changes */
export function moveSandbox(paths: Paths, from: string, to: string): void {
  if (existsSync(folderOf(paths, from)) && !existsSync(folderOf(paths, to)))
    renameSync(folderOf(paths, from), folderOf(paths, to));
}

/** What starts an app: its file, or for a restricted one the script; never the file in its place */
export const startOf = (paths: Paths, app: InstalledApp, file: string): string =>
  app.sandbox ? launcherOf(paths, app.id) : file;

/** Whether bubblewrap is there and the system lets it work (Ubuntu 24.04 can forbid it through AppArmor) */
export const sandboxWorks = (run: Runner): boolean =>
  run("bwrap", ["--ro-bind", "/", "/", "--unshare-pid", "--proc", "/proc", "--dev", "/dev", "true"]).ok;
