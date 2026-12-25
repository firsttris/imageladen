import { spawnSync } from "node:child_process";
import { join } from "node:path";
import type { Category } from "../../shared/catalog.ts";
import { replaceFile } from "../files.ts";
import { desktopFileOf, type Paths } from "../paths.ts";
import { desktopEntry } from "./desktop.ts";
import { type Extracted, iconFolder } from "./extract.ts";

export { desktopFileOf };

export type Integration = { desktopFile: string; iconFiles: string[] };

export type IntegrateOptions = {
  paths: Paths;
  id: string;
  name: string;
  category: Category;
  version: string;
  file: string;
  /** The script that restricts the app, when it is restricted */
  start?: string;
  extracted: Extracted;
};

/** Where the icon of an AppImage goes: one file at most, in the folder of its size */
export const iconFilesOf = (paths: Paths, id: string, { icon }: Extracted): string[] =>
  icon ? [join(paths.icons, iconFolder(icon), "apps", `imageladen-${id}.${icon.kind}`)] : [];

/** Writes the icon and the entry; an older icon in another size is the caller's to remove, after its record */
export function integrate(options: IntegrateOptions): Integration {
  const { paths, id, extracted } = options;
  const iconFiles = iconFilesOf(paths, id, extracted);
  for (const iconFile of iconFiles) if (extracted.icon) replaceFile(iconFile, extracted.icon.data);
  const desktopFile = desktopFileOf(paths, id);
  replaceFile(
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
