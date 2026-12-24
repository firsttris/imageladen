import type { AppListExport } from "../../shared/app-list.ts";
import { type InstalledApp, pinnedVersion } from "../../shared/installed.ts";
import { SELF } from "../../shared/self.ts";
import { variantFor } from "../assets/index.ts";

/** The installed apps as a list for another computer; Imageladen itself is not part of it */
export function appListOf(installed: InstalledApp[]): AppListExport {
  const apps = installed.filter((app) => app.id !== SELF.id);
  return {
    list: {
      imageladen: 1,
      apps: apps
        .filter((app) => app.repo !== "")
        .map((app) => {
          const pinned = pinnedVersion(app);
          const variant = variantFor(app);
          return {
            id: app.id,
            name: app.name,
            repo: app.repo,
            mode: app.mode,
            ...(pinned ? { pinned } : {}),
            ...(variant ? { variant } : {}),
          };
        }),
    },
    left: apps.filter((app) => app.repo === "").map((app) => app.name),
  };
}
