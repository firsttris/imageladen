import { existsSync } from "node:fs";
import { join } from "node:path";

/**
 * The source repositories, as shallow sparse clones (PLAN.md, "Sources"). Each run fetches the newest state.
 * Each brings its LICENSE file, which goes into the catalog's NOTICE (catalog/notice.ts); the licenses are
 * those of the LICENSE files at the time of writing (checked 2026-12-20).
 */
export const SOURCES = {
  am: {
    title: "AM",
    url: "https://github.com/ivan-hc/AM",
    license: "GPL-3.0",
    use: "app names, descriptions and repositories",
    paths: ["programs/x86_64", "programs/x86_64-appimages", "LICENSE"],
  },
  hub: {
    title: "AppImageHub",
    url: "https://github.com/AppImage/appimage.github.io",
    license: "MIT",
    use: "categories and screenshots",
    paths: ["apps", "LICENSE"],
  },
  icons: {
    title: "Portable Linux Apps",
    url: "https://github.com/Portable-Linux-Apps/Portable-Linux-Apps.github.io",
    license: "GPL-3.0",
    use: "icons",
    paths: ["icons", "LICENSE"],
  },
} as const;

export type SourceName = keyof typeof SOURCES;

const git = (args: string[], cwd?: string) => {
  const result = Bun.spawnSync(["git", ...args], { cwd, stderr: "pipe" });
  if (result.exitCode !== 0) throw new Error(`git ${args.join(" ")}: ${result.stderr.toString()}`);
};

export function fetchSource(name: SourceName, root: string): string {
  const { url, paths } = SOURCES[name];
  const dir = join(root, name);
  const sparse = ["sparse-checkout", "set", "--no-cone", ...paths.map((path) => `/${path}`)];
  if (existsSync(join(dir, ".git"))) {
    // Set again, so a clone from before a path was added (LICENSE) gets it
    git(sparse, dir);
    git(["fetch", "--quiet", "--depth", "1", "origin", "HEAD"], dir);
    git(["reset", "--quiet", "--hard", "FETCH_HEAD"], dir);
  } else {
    git(["clone", "--quiet", "--depth", "1", "--filter=blob:none", "--no-checkout", url, dir]);
    git(sparse, dir);
    git(["checkout", "--quiet"], dir);
  }
  return dir;
}

/** The commit a fetched source is at, recorded in the catalog so its sources can be found again */
export function sourceCommit(dir: string): string {
  const result = Bun.spawnSync(["git", "rev-parse", "HEAD"], { cwd: dir, stderr: "pipe" });
  if (result.exitCode !== 0) throw new Error(`git rev-parse in ${dir}: ${result.stderr.toString()}`);
  return result.stdout.toString().trim();
}
