import {
  closeSync,
  linkSync,
  mkdirSync,
  openSync,
  readFileSync,
  renameSync,
  rmSync,
  statSync,
  writeSync,
} from "node:fs";
import { uptime } from "node:os";
import { join } from "node:path";

/**
 * One lock file per app, so the service and the command line never change the same app at once (PLAN.md,
 * "Rules that make it usable for agents"). It names the process; a lock whose process is gone is taken over.
 */
export type Lock = { release: () => void };

const readOr = (file: string): string | undefined => {
  try {
    return readFileSync(file, "utf8");
  } catch {
    return undefined;
  }
};

const bootId = () => readOr("/proc/sys/kernel/random/boot_id")?.trim() ?? "";

/** When a process started, in ticks since the boot: field 22 of its `stat`, counted behind the name (proc(5)) */
const startOf = (pid: number) => readOr(`/proc/${pid}/stat`)?.split(") ").at(-1)?.split(" ")[19] ?? "";

/** What names a process for good: its number alone soon belongs to another, after a restart above all */
const holderText = (pid: number) => [pid, startOf(pid), bootId()].join(" ");

const exists = (pid: number) => {
  try {
    process.kill(pid, 0);
    return true;
  } catch (error) {
    return (error as NodeJS.ErrnoException).code === "EPERM";
  }
};

type Holder = { pid: number; start?: string; boot?: string };

const holderOf = (file: string): Holder | undefined => {
  const [number, start, boot] = readOr(file)?.split(" ") ?? [];
  const pid = Number(number);
  return Number.isInteger(pid) && pid > 0 ? { pid, start, boot } : undefined;
};

/** Made before the computer started: whoever made it is gone, whatever runs under its number now */
const beforeBoot = (file: string) => {
  try {
    return statSync(file).mtimeMs < Date.now() - uptime() * 1000;
  } catch {
    return false;
  }
};

/** The process that made the lock still runs; a lock of versions before 0.0.15 holds only the number */
const alive = (file: string, { pid, start, boot }: Holder) =>
  start ? boot === bootId() && start === startOf(pid) : !beforeBoot(file) && exists(pid);

/** How long a lock without a holder written is taken as one being made, not as left by a crash */
const UNWRITTEN_GRACE_MS = 10_000;

const young = (file: string) => {
  try {
    return Date.now() - statSync(file).mtimeMs < UNWRITTEN_GRACE_MS;
  } catch {
    return false;
  }
};

/**
 * Whether a lock is held: its process lives. A lock is made in two steps (created, then the pid written), so
 * one without a holder is held while it is young, else a taker between the steps would take it too.
 */
const held = (file: string) => {
  const holder = holderOf(file);
  return holder === undefined ? young(file) : alive(file, holder);
};

/**
 * Moves a stale lock out of the way. Reading the holder and deleting the file are two steps, so two takers
 * could both see the same dead holder and the slower one would delete the lock the faster one just made: the
 * file is renamed to a name of our own first (atomic), and the holder checked again there. A live lock taken
 * by mistake is linked back, which fails without harm when a new lock is already in its place.
 */
export function takeOverStale(file: string, pid = process.pid): boolean {
  if (held(file)) return false;
  const aside = `${file}.${pid}.stale`;
  try {
    renameSync(file, aside);
  } catch {
    return true;
  }
  const live = held(aside);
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
      try {
        writeSync(fd, holderText(pid));
      } catch {
        // A full disk: removing an app must work then above all, and an empty lock holds for ten seconds
      } finally {
        closeSync(fd);
      }
      return { release: () => rmSync(file, { force: true }) };
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== "EEXIST" || attempt === 2) return undefined;
      if (!takeOverStale(file, pid)) return undefined;
    }
  }
  return undefined;
}
