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
};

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
  };
}
