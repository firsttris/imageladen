import { closeSync, mkdirSync, openSync, readFileSync, rmSync, writeSync } from "node:fs";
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
      const holder = Number(readFileSync(file, "utf8"));
      if (Number.isInteger(holder) && holder > 0 && alive(holder)) return undefined;
      rmSync(file, { force: true });
    }
  }
  return undefined;
}
