import { realpathSync } from "node:fs";
import { join } from "node:path";

/** Where Imageladen keeps its files (PLAN.md, "Layout on disk"); everything derives from HOME and XDG_DATA_HOME */
export type Paths = {
  home: string;
  applications: string;
  dataHome: string;
  data: string;
  database: string;
  desktopEntries: string;
  icons: string;
  /** systemd user units: the timer for the daily update check */
  userUnits: string;
  /** Where the `laden` link goes; on PATH in the common desktop distributions */
  bin: string;
};

/** The start menu entry of an app (PLAN.md, "Layout on disk"): `imageladen-<id>` in the user's data folder */
export const desktopFileOf = (paths: Paths, id: string) =>
  join(paths.desktopEntries, `imageladen-${id}.desktop`);

export function resolvePaths(env: Record<string, string | undefined> = process.env): Paths {
  const home = env.HOME;
  if (!home) throw new Error("HOME is not set");
  const dataHome = env.XDG_DATA_HOME || join(home, ".local", "share");
  const data = join(dataHome, "imageladen");
  return {
    home,
    applications: join(home, "Applications"),
    dataHome,
    data,
    database: join(data, "imageladen.db"),
    desktopEntries: join(dataHome, "applications"),
    icons: join(dataHome, "icons", "hicolor"),
    userUnits: join(env.XDG_CONFIG_HOME || join(home, ".config"), "systemd", "user"),
    bin: join(home, ".local", "bin"),
  };
}

/**
 * A file's path with its links resolved, so one file is one file under every name it has: on Fedora Atomic and
 * other image-based systems /home is a link to /var/home, and HOME may be either. The path as given when it
 * cannot be resolved.
 */
export function canonical(path: string): string {
  try {
    return realpathSync(path);
  } catch {
    return path;
  }
}
