import {
  closeSync,
  existsSync,
  fstatSync,
  fsync,
  openSync,
  readFileSync,
  renameSync,
  rmSync,
  statSync,
  utimesSync,
  writeFileSync,
} from "node:fs";
import { promisify } from "node:util";
import { isDiskFull, writeAll } from "../files.ts";
import type { Fetcher } from "../github/http.ts";
import { sha256 } from "./sha256.ts";
import { type Stall, watchStall } from "./stall.ts";

/**
 * Downloads a release file (PLAN.md, module `installer`): into `<file>.part`, resumed with a Range request when
 * a part is there, checked against GitHub's SHA-256 digest where the release offers one. An interrupted download
 * keeps the part for the next try; a wrong checksum deletes it.
 */

export type DownloadFailure =
  | { code: "download_interrupted"; received: number; reason: string; status?: number }
  | { code: "checksum_mismatch"; expected: string; actual: string }
  | { code: "disk_full" };

export type DownloadResult = { ok: true; digest: string; size: number } | ({ ok: false } & DownloadFailure);

export type DownloadOptions = {
  url: string;
  file: string;
  /** `sha256:<hex>` from the release, when GitHub has one */
  digest: string | null;
  /** The length the release gives, when it gives one */
  size?: number | null;
  /** What a part must come from to be gone on with; the address, unless the file behind it gets replaced */
  source?: string;
  fetcher?: Fetcher;
  signal?: AbortSignal;
  onProgress?: (received: number, total: number | null) => void;
  /** How long nothing may come before the connection counts as dead; tests shorten it */
  stallMs?: number;
};

/** Streams the answer into the part file; the count of bytes in it, or why it stopped */
async function receive(
  res: Response,
  part: string,
  start: number,
  stall: Stall,
  onProgress?: DownloadOptions["onProgress"],
) {
  const length = Number(res.headers.get("content-length"));
  const total = Number.isFinite(length) && length > 0 ? start + length : null;
  const fd = openSync(part, start > 0 ? "a" : "w");
  // let: a running count over the streamed chunks, read by the progress callback
  let received = start;
  try {
    if (fstatSync(fd).size !== start) throw new Error("the part has changed");
    if (!res.body) throw new Error("empty answer");
    for await (const chunk of res.body) {
      stall.alive();
      writeAll(fd, chunk);
      received += chunk.byteLength;
      onProgress?.(received, total);
    }
    // On the disk before it gets its name: a power cut must not leave a broken app that counts as installed
    await promisify(fsync)(fd);
    return { received, total };
  } finally {
    closeSync(fd);
  }
}

/**
 * Where a part came from, next to it: a part of another file (another asset of the same version, a release
 * whose file was replaced) is never resumed, also when GitHub gives no digest to catch it afterwards
 */
const sourceOf = (part: string) => `${part}.from`;

function dropPart(part: string): void {
  rmSync(part, { force: true });
  rmSync(sourceOf(part), { force: true });
}

/** How much of the file from this source is there already */
export function partSize(part: string, source: string): number {
  const from = existsSync(sourceOf(part)) ? readFileSync(sourceOf(part), "utf8") : undefined;
  return existsSync(part) && from === source ? statSync(part).size : 0;
}

/** Where the download goes on; at the start a part of anything else is cleared away and the source noted */
function resumable(part: string, source: string): number {
  const size = partSize(part, source);
  if (size > 0) return size;
  rmSync(part, { force: true });
  writeFileSync(sourceOf(part), source);
  return 0;
}

/** Gets what is missing of the part; undefined when it is complete, as far as the server says */
async function fetchPart(options: DownloadOptions, part: string): Promise<DownloadFailure | undefined> {
  const { url, fetcher = fetch, signal } = options;
  const start = resumable(part, options.source ?? url);
  // Complete already, when the program ended while it was checked
  if (start > 0 && start === options.size) return undefined;
  // In use again: tidying up goes by the time (parts.ts)
  if (start > 0) utimesSync(part, new Date(), new Date());
  const stall = watchStall(signal, options.stallMs);
  try {
    const res = await fetcher(url, {
      headers: { "user-agent": "imageladen", ...(start > 0 ? { range: `bytes=${start}-` } : {}) },
      redirect: "follow",
      signal: stall.signal,
    });
    if (!res.ok) {
      await res.body?.cancel();
      // 416: the part is as long as the file or longer (a re-uploaded asset); it cannot be resumed
      if (res.status === 416 && start > 0) {
        rmSync(part, { force: true });
        return fetchPart(options, part);
      }
      const { status } = res;
      return { code: "download_interrupted", received: start, reason: `HTTP ${status}`, status };
    }
    // A server that ignores Range sends the whole file again
    const from = res.status === 206 ? start : 0;
    const { received, total } = await receive(res, part, from, stall, options.onProgress);
    const expected = total ?? options.size ?? null;
    if (expected !== null && received < expected)
      return { code: "download_interrupted", received, reason: "connection closed early" };
    return undefined;
  } catch (error) {
    if (isDiskFull(error)) {
      // Kept for a later try it would keep the disk full, for everything else too
      dropPart(part);
      return { code: "disk_full" };
    }
    const received = existsSync(part) ? statSync(part).size : 0;
    return { code: "download_interrupted", received, reason: (error as Error).message };
  } finally {
    stall.stop();
  }
}

export async function download(options: DownloadOptions): Promise<DownloadResult> {
  const { file } = options;
  const part = `${file}.part`;
  const failure = await fetchPart(options, part);
  if (failure) return { ok: false, ...failure };
  const actual = await sha256(part);
  if (options.digest?.startsWith("sha256:") && options.digest.toLowerCase() !== actual) {
    dropPart(part);
    return { ok: false, code: "checksum_mismatch", expected: options.digest, actual };
  }
  renameSync(part, file);
  rmSync(sourceOf(part), { force: true });
  return { ok: true, digest: actual, size: statSync(file).size };
}
