import {
  closeSync,
  linkSync,
  mkdirSync,
  openSync,
  readFileSync,
  renameSync,
  rmSync,
  writeSync,
} from "node:fs";
import { join } from "node:path";

/**
 * One lock file per app, so the service and the command line never change the same app at once (PLAN.md,
 * "Rules that make it usable for agents"). It holds the process id; a lock whose process is gone is taken over.
 */
export type Lock = { release: () => void };

const alive = (pid: number) => {
  try {
    process.kill(pid, 0);
    return true;
  } catch (error) {
    return (error as NodeJS.ErrnoException).code === "EPERM";
  }
};

const holderOf = (file: string) => {
  try {
    const holder = Number(readFileSync(file, "utf8"));
    return Number.isInteger(holder) && holder > 0 ? holder : undefined;
  } catch {
    return undefined;
  }
};

/**
 * Moves a stale lock out of the way. Reading the holder and deleting the file are two steps, so two takers
 * could both see the same dead holder and the slower one would delete the lock the faster one just made: the
 * file is renamed to a name of our own first (atomic), and the holder checked again there. A live lock taken
 * by mistake is linked back, which fails without harm when a new lock is already in its place.
 */
export function takeOverStale(file: string, pid = process.pid): boolean {
  const holder = holderOf(file);
  if (holder !== undefined && alive(holder)) return false;
  const aside = `${file}.${pid}.stale`;
  try {
    renameSync(file, aside);
  } catch {
    return true;
  }
  const moved = holderOf(aside);
  const live = moved !== undefined && alive(moved);
  if (live) {
    try {
      linkSync(aside, file);
    } catch {
      // a new lock took its place; that one is valid, so nothing is lost
    }
  }
  rmSync(aside, { force: true });
  return !live;
}

export function acquireLock(dir: string, id: string, pid = process.pid): Lock | undefined {
  mkdirSync(dir, { recursive: true });
  const file = join(dir, `${id}.lock`);
  for (const attempt of [1, 2]) {
    try {
      const fd = openSync(file, "wx");
      writeSync(fd, String(pid));
      closeSync(fd);
      return { release: () => rmSync(file, { force: true }) };
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== "EEXIST" || attempt === 2) return undefined;
      if (!takeOverStale(file, pid)) return undefined;
    }
  }
  return undefined;
}
