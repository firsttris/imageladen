import { spawnSync } from "node:child_process";
import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import type { Category } from "../../shared/catalog.ts";
import type { Paths } from "../paths.ts";
import { desktopEntry } from "./desktop.ts";
import { type Extracted, iconFolder } from "./extract.ts";

/** The start menu entry and its icon (PLAN.md, "Layout on disk"): `imageladen-<id>` in the user's data folder */

export const desktopFileOf = (paths: Paths, id: string) =>
  join(paths.desktopEntries, `imageladen-${id}.desktop`);

export type Integration = { desktopFile: string; iconFiles: string[] };

export type IntegrateOptions = {
  paths: Paths;
  id: string;
  name: string;
  category: Category;
  version: string;
  file: string;
  extracted: Extracted;
};

/** Writes the icon and the entry; an older icon of the app in another size is removed first */
export function integrate(options: IntegrateOptions, previousIcons: string[] = []): Integration {
  const { paths, id, extracted } = options;
  for (const icon of previousIcons) rmSync(icon, { force: true });
  const iconFiles = extracted.icon
    ? [join(paths.icons, iconFolder(extracted.icon), "apps", `imageladen-${id}.${extracted.icon.kind}`)]
    : [];
  for (const iconFile of iconFiles) {
    mkdirSync(dirname(iconFile), { recursive: true });
    if (extracted.icon) writeFileSync(iconFile, extracted.icon.data);
  }
  const desktopFile = desktopFileOf(paths, id);
  mkdirSync(paths.desktopEntries, { recursive: true });
  writeFileSync(
    desktopFile,
    desktopEntry(extracted.desktop, {
      ...options,
      icon: iconFiles.length > 0 ? `imageladen-${id}` : "application-x-executable",
    }),
  );
  refreshMenus(paths);
  return { desktopFile, iconFiles };
}

/** Lets the desktop see new entries right away where the tool is installed; menus also notice by themselves */
export function refreshMenus(paths: Paths): void {
  spawnSync("update-desktop-database", [paths.desktopEntries], { stdio: "ignore", timeout: 10_000 });
}
