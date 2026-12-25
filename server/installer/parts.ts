import { existsSync, readdirSync, rmdirSync, rmSync, statSync } from "node:fs";
import { join } from "node:path";
import { acquireLock } from "./lock.ts";

/**
 * What downloads leave: `<version>.AppImage.part`, and beside it `.part.from` with its address (`download.ts`). That
 * second file tells it from the part of a browser, which looks the same and is not ours to delete.
 */
const partsIn = (folder: string): string[] => {
  try {
    return readdirSync(folder)
      .filter((name) => name.endsWith(".AppImage.part"))
      .map((name) => join(folder, name))
      .filter((part) => existsSync(`${part}.from`));
  } catch {
    return [];
  }
};

/** Deletes the parts in an app's folder, with `before` only those not written to since */
export function dropParts(folder: string, before = Number.POSITIVE_INFINITY): void {
  for (const part of partsIn(folder)) {
    if (statSync(part).mtimeMs >= before) continue;
    rmSync(part, { force: true });
    rmSync(`${part}.from`, { force: true });
  }
}

/** Deletes an app's folder when nothing is left in it */
export function dropEmptyFolder(folder: string): void {
  try {
    rmdirSync(folder);
  } catch {
    // Not empty, or gone already
  }
}

/**
 * Drops old parts below the install folder, also those of an app whose first install was never finished. Each app's
 * lock is taken for it: someone may be going on with the download right now.
 */
export function dropOldParts(installFolder: string, locks: string, before: number): void {
  const folders = (() => {
    try {
      return readdirSync(installFolder, { withFileTypes: true }).filter((entry) => entry.isDirectory());
    } catch {
      return [];
    }
  })();
  for (const { name } of folders) {
    const folder = join(installFolder, name);
    if (partsIn(folder).length === 0) continue;
    const lock = acquireLock(locks, name);
    if (!lock) continue;
    try {
      dropParts(folder, before);
      dropEmptyFolder(folder);
    } finally {
      lock.release();
    }
  }
}
