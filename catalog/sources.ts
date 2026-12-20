import { existsSync } from "node:fs";
import { join } from "node:path";

/**
 * The source repositories, as shallow sparse clones (PLAN.md, "Sources"). Each run fetches the newest state.
 */
export const SOURCES = {
  am: { url: "https://github.com/ivan-hc/AM", paths: ["programs/x86_64", "programs/x86_64-appimages"] },
  hub: { url: "https://github.com/AppImage/appimage.github.io", paths: ["apps"] },
  icons: { url: "https://github.com/Portable-Linux-Apps/Portable-Linux-Apps.github.io", paths: ["icons"] },
} as const;

export type SourceName = keyof typeof SOURCES;

const git = (args: string[], cwd?: string) => {
  const result = Bun.spawnSync(["git", ...args], { cwd, stderr: "pipe" });
  if (result.exitCode !== 0) throw new Error(`git ${args.join(" ")}: ${result.stderr.toString()}`);
};

export function fetchSource(name: SourceName, root: string): string {
  const { url, paths } = SOURCES[name];
  const dir = join(root, name);
  if (existsSync(join(dir, ".git"))) {
    git(["fetch", "--quiet", "--depth", "1", "origin", "HEAD"], dir);
    git(["reset", "--quiet", "--hard", "FETCH_HEAD"], dir);
  } else {
    git(["clone", "--quiet", "--depth", "1", "--filter=blob:none", "--no-checkout", url, dir]);
    git(["sparse-checkout", "set", "--no-cone", ...paths.map((path) => `/${path}`)], dir);
    git(["checkout", "--quiet"], dir);
  }
  return dir;
}
