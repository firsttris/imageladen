import {
  chmodSync,
  existsSync,
  linkSync,
  mkdirSync,
  readFileSync,
  renameSync,
  rmSync,
  statfsSync,
  statSync,
  writeFileSync,
  writeSync,
} from "node:fs";
import { copyFile, open } from "node:fs/promises";
import { dirname } from "node:path";

/** Writing files so that a full disk or a crash leaves the old state or the new one, never half of a file */

const codeOf = (error: unknown) => (error as NodeJS.ErrnoException | undefined)?.code;

/** No space left, said by the file system, a quota or SQLite; Drizzle wraps SQLite's error */
export const isDiskFull = (error: unknown): boolean =>
  ["ENOSPC", "EDQUOT", "SQLITE_FULL"].includes(codeOf(error) ?? codeOf((error as Error)?.cause) ?? "");

/** Writes all of it: on a disk that fills up a write takes a part and says so only in what it returns */
export function writeAll(fd: number, data: Uint8Array, position?: number): void {
  // let: how far the writes have got
  let done = 0;
  while (done < data.length)
    done += writeSync(
      fd,
      data,
      done,
      data.length - done,
      position === undefined ? undefined : position + done,
    );
}

/** Replaces a file in one step, so nothing ever reads half of it; `mode` for one only the user may read */
export function replaceFile(file: string, data: string | Uint8Array, mode?: number): void {
  mkdirSync(dirname(file), { recursive: true });
  const next = `${file}.new`;
  try {
    // One left by a crash would keep its own mode
    if (mode !== undefined) rmSync(next, { force: true });
    writeFileSync(next, data, { mode });
    renameSync(next, file);
  } catch (error) {
    rmSync(next, { force: true });
    throw error;
  }
}

/** What became of a file to move: `copied` when the original could not be deleted, `gone` when there was none */
export type Moved = "moved" | "copied" | "gone";

async function syncFile(file: string): Promise<void> {
  const handle = await open(file, "r");
  try {
    await handle.sync();
  } finally {
    await handle.close();
  }
}

/**
 * Moves a file, by a copy where it cannot be moved (another file system, a read-only medium). The copy gets its name
 * only once it is complete and on the disk. `gone`: another process has just moved it.
 */
export async function moveFile(from: string, to: string): Promise<Moved> {
  try {
    renameSync(from, to);
    return "moved";
  } catch (error) {
    if (codeOf(error) === "ENOENT") return "gone";
  }
  const part = `${to}.copy`;
  try {
    await copyFile(from, part);
    await syncFile(part);
    renameSync(part, to);
  } catch (error) {
    rmSync(part, { force: true });
    if (codeOf(error) === "ENOENT") return "gone";
    throw error;
  }
  try {
    rmSync(from);
    return "moved";
  } catch {
    // On a read-only medium the original stays where it is; the copy is the one that counts
    return "copied";
  }
}

export type Kept = { putBack: () => void; forget: () => void };

/**
 * Keeps small files as they are now. A second link to each needs no space, so `putBack` works on a full disk too;
 * whoever writes them meanwhile must replace them (`replaceFile`), not write into them. `forget` ends it.
 */
export function keep(files: string[]): Kept {
  const kept = [...new Set(files)].map((file) => {
    const old = `${file}.old`;
    if (!existsSync(file)) return { file, restore: () => rmSync(file, { force: true }), old };
    const { mode } = statSync(file);
    const data = readFileSync(file);
    rmSync(old, { force: true });
    try {
      linkSync(file, old);
      return { file, restore: () => renameSync(old, file), old };
    } catch {
      // A file system without links: written again, as far as there is space
      const write = () => {
        replaceFile(file, data);
        chmodSync(file, mode);
      };
      return { file, restore: write, old };
    }
  });
  return {
    putBack: () => {
      for (const { file, restore } of kept) {
        try {
          restore();
        } catch (error) {
          console.error(`putting back ${file}: ${(error as Error).message}`);
        }
      }
      // Renaming a file to another link of the same file leaves both (rename(2))
      for (const { old } of kept) rmSync(old, { force: true });
    },
    forget: () => {
      for (const { old } of kept) rmSync(old, { force: true });
    },
  };
}

/** Whether a folder's disk has room for so many bytes; true where that cannot be told */
export function hasRoom(folder: string, bytes: number): boolean {
  try {
    const { bavail, bsize } = statfsSync(folder);
    return bavail * bsize >= bytes;
  } catch {
    return true;
  }
}
