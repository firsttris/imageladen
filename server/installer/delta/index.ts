import { closeSync, fsync, ftruncateSync, openSync, readSync, renameSync, rmSync, statSync } from "node:fs";
import { join } from "node:path";
import { promisify } from "node:util";
import { inPool } from "../../../shared/pool.ts";
import { writeAll } from "../../files.ts";
import type { Fetcher } from "../../github/http.ts";
import { sha256 } from "../sha256.ts";
import { STALL_MS, watchStall } from "../stall.ts";
import { type Control, maxControlSize, parseControl } from "./control.ts";
import { findBlocks, type Source } from "./match.ts";

/**
 * An update that downloads only what the installed version does not have already (PLAN.md, "Delta updates"): the
 * release's `.zsync` file tells the blocks of the new AppImage, those the old file has are copied, the rest comes in
 * Range requests. What comes out counts only with the SHA-256 GitHub publishes; whatever goes wrong before ends in
 * `undefined`, and the caller downloads the whole file.
 */

/** Gaps shorter than this are downloaded along: a request costs about as much */
const JOIN_GAPS = 64 * 1024;
const MAX_RANGES = 400;
const REQUESTS_AT_ONCE = 4;
/** With less than this saved, the plain download is quicker, and it can be resumed */
const MIN_SAVED = 0.2;
const PIECE = 1024 * 1024;

export type DeltaOptions = {
  /** The installed AppImage */
  old: string;
  url: string;
  controlUrl: string;
  file: string;
  /** Where the file is put together, in the same folder */
  part: string;
  size: number;
  /** `sha256:<hex>` from the release */
  digest: string;
  fetcher: Fetcher;
  signal?: AbortSignal;
  onProgress?: (received: number, total: number) => void;
};

export type Range = { from: number; to: number };

/** The bytes to download (`to` is behind the last one), with short gaps between them closed */
export function missingRanges(
  found: Float64Array,
  { blockSize, length }: Control,
  join = JOIN_GAPS,
): Range[] {
  const ranges: Range[] = [];
  for (const [block, source] of found.entries()) {
    if (source !== -1) continue;
    const from = block * blockSize;
    const to = Math.min(length, from + blockSize);
    const last = ranges.at(-1);
    if (last && from - last.to <= join) last.to = to;
    else ranges.push({ from, to });
  }
  return ranges;
}

const userAgent = { "user-agent": "imageladen" };

async function fetchControl({
  controlUrl,
  size,
  fetcher,
  signal,
}: DeltaOptions): Promise<Control | undefined> {
  const timeout = AbortSignal.timeout(STALL_MS);
  const res = await fetcher(controlUrl, {
    headers: userAgent,
    redirect: "follow",
    signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
  });
  if (!res.ok || !res.body) {
    await res.body?.cancel();
    return undefined;
  }
  const chunks: Uint8Array[] = [];
  // let: what has arrived; the length the server states is not to be relied on
  let received = 0;
  for await (const chunk of res.body) {
    received += chunk.byteLength;
    if (received > maxControlSize(size)) return undefined;
    chunks.push(chunk);
  }
  const control = parseControl(Buffer.concat(chunks));
  return control?.length === size ? control : undefined;
}

function sourceOf(fd: number): Source {
  const { size } = statSync(`/proc/self/fd/${fd}`);
  const read = (position: number, length: number) => {
    const data = new Uint8Array(Math.max(0, Math.min(length, size - position)));
    return data.subarray(0, readSync(fd, data, 0, data.length, position));
  };
  return { size, read };
}

/** Copies the blocks the old file has, runs of neighbours in one go */
async function copyFound(found: Float64Array, { blockSize, length }: Control, old: Source, out: number) {
  // let: the first block of a run whose blocks lie one after the other in both files
  let start = 0;
  // let: what has been copied since the last pause
  let copied = 0;
  while (start < found.length) {
    const source = found[start] ?? -1;
    // let: grows as long as the next block belongs to the run
    let end = start + 1;
    while (
      source !== -1 &&
      (end - start) * blockSize < PIECE &&
      found[end] === source + (end - start) * blockSize
    )
      end++;
    if (source !== -1) {
      const to = Math.min(length, end * blockSize);
      const data = old.read(source, to - start * blockSize);
      writeAll(out, data, start * blockSize);
      copied += data.length;
    }
    start = end;
    if (copied >= PIECE) {
      copied = 0;
      await new Promise((resolve) => setImmediate(resolve));
    }
  }
}

/** Downloads the ranges into their places; throws when the server does not answer with exactly these bytes */
async function fetchRanges(ranges: Range[], out: number, options: DeltaOptions) {
  const { url, fetcher, signal, onProgress } = options;
  const total = ranges.reduce((sum, { from, to }) => sum + to - from, 0);
  const progress = { received: 0 };
  const stop = new AbortController();
  const stall = watchStall(signal ? AbortSignal.any([signal, stop.signal]) : stop.signal);
  const fetchOne = async ({ from, to }: Range) => {
    const headers = { ...userAgent, range: `bytes=${from}-${to - 1}` };
    const res = await fetcher(url, { headers, redirect: "follow", signal: stall.signal });
    if (res.status !== 206 || !res.body) {
      await res.body?.cancel();
      throw new Error(`HTTP ${res.status}`);
    }
    // let: where the next chunk of this range goes
    let at = from;
    for await (const chunk of res.body) {
      if (at + chunk.byteLength > to) throw new Error("more than asked for");
      stall.alive();
      writeAll(out, chunk, at);
      at += chunk.byteLength;
      progress.received += chunk.byteLength;
      onProgress?.(progress.received, total);
    }
    if (at !== to) throw new Error("connection closed early");
  };
  onProgress?.(0, total);
  // One that fails ends the others, and all are waited for: none may write once the file is closed
  const failed = await inPool(REQUESTS_AT_ONCE, ranges, (range) =>
    fetchOne(range).then(
      () => undefined,
      (error: Error) => {
        stop.abort();
        return error;
      },
    ),
  );
  stall.stop();
  const [error] = failed.filter((item) => item !== undefined);
  if (error) throw error;
}

async function assemble(options: DeltaOptions, oldFd: number, part: string): Promise<boolean> {
  const control = await fetchControl(options);
  if (!control) return false;
  const old = sourceOf(oldFd);
  const found = await findBlocks(control, old, options.signal);
  if (!found) return false;
  const ranges = missingRanges(found, control);
  const missing = ranges.reduce((sum, { from, to }) => sum + to - from, 0);
  if (missing > control.length * (1 - MIN_SAVED) || ranges.length > MAX_RANGES) return false;
  const out = openSync(part, "w");
  try {
    ftruncateSync(out, control.length);
    await copyFound(found, control, old, out);
    await fetchRanges(ranges, out, options);
    await promisify(fsync)(out);
  } finally {
    closeSync(out);
  }
  return (await sha256(part)) === options.digest.toLowerCase();
}

/** One place per app, so what a killed update leaves is overwritten by the next one, and goes with the app */
export const deltaPartOf = (folder: string, id: string) => join(folder, `.${id}.delta`);

/** The new version put together from the old one; undefined when that is not possible or not worth it */
export async function deltaDownload(
  options: DeltaOptions,
): Promise<{ digest: string; size: number } | undefined> {
  const { part } = options;
  const oldFd = (() => {
    try {
      return openSync(options.old, "r");
    } catch {
      return undefined;
    }
  })();
  if (oldFd === undefined) return undefined;
  try {
    if (!(await assemble(options, oldFd, part))) return undefined;
    renameSync(part, options.file);
    return { digest: options.digest.toLowerCase(), size: options.size };
  } catch {
    // No network, no space, a server without ranges: the plain download says what is wrong, if it still is
    return undefined;
  } finally {
    closeSync(oldFd);
    rmSync(part, { force: true });
  }
}
