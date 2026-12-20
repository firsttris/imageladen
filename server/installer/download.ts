import {
  closeSync,
  existsSync,
  openSync,
  readFileSync,
  renameSync,
  rmSync,
  statSync,
  writeFileSync,
  writeSync,
} from "node:fs";
import type { Fetcher } from "../github/http.ts";

/**
 * Downloads a release file (PLAN.md, module `installer`): into `<file>.part`, resumed with a Range request when
 * a part is there, checked against GitHub's SHA-256 digest where the release offers one. An interrupted download
 * keeps the part for the next try; a wrong checksum deletes it.
 */

export type DownloadFailure =
  | { code: "download_interrupted"; received: number; reason: string }
  | { code: "checksum_mismatch"; expected: string; actual: string }
  | { code: "disk_full" };

export type DownloadResult = { ok: true; digest: string; size: number } | ({ ok: false } & DownloadFailure);

export type DownloadOptions = {
  url: string;
  file: string;
  /** `sha256:<hex>` from the release, when GitHub has one */
  digest: string | null;
  fetcher?: Fetcher;
  signal?: AbortSignal;
  onProgress?: (received: number, total: number | null) => void;
};

export async function sha256(file: string): Promise<string> {
  const hasher = new Bun.CryptoHasher("sha256");
  for await (const chunk of Bun.file(file).stream()) hasher.update(chunk);
  return `sha256:${hasher.digest("hex")}`;
}

const isDiskFull = (error: unknown) => (error as NodeJS.ErrnoException)?.code === "ENOSPC";

/** Streams the answer into the part file; the count of bytes in it, or why it stopped */
async function receive(res: Response, part: string, start: number, options: DownloadOptions) {
  const length = Number(res.headers.get("content-length"));
  const total = Number.isFinite(length) && length > 0 ? start + length : null;
  const fd = openSync(part, start > 0 ? "a" : "w");
  // let: a running count over the streamed chunks, read by the progress callback
  let received = start;
  try {
    if (!res.body) throw new Error("empty answer");
    for await (const chunk of res.body) {
      writeSync(fd, chunk);
      received += chunk.byteLength;
      options.onProgress?.(received, total);
    }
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

function resumable(part: string, url: string): number {
  const from = existsSync(sourceOf(part)) ? readFileSync(sourceOf(part), "utf8") : undefined;
  if (existsSync(part) && from === url) return statSync(part).size;
  rmSync(part, { force: true });
  writeFileSync(sourceOf(part), url);
  return 0;
}

export async function download(options: DownloadOptions): Promise<DownloadResult> {
  const { url, file, fetcher = fetch, signal } = options;
  const part = `${file}.part`;
  const start = resumable(part, url);
  try {
    const res = await fetcher(url, {
      headers: { "user-agent": "imageladen", ...(start > 0 ? { range: `bytes=${start}-` } : {}) },
      redirect: "follow",
      signal,
    });
    if (!res.ok) {
      await res.body?.cancel();
      // 416: the part is as long as the file or longer (a re-uploaded asset); it cannot be resumed
      if (res.status === 416 && start > 0) {
        rmSync(part, { force: true });
        return download(options);
      }
      return { ok: false, code: "download_interrupted", received: start, reason: `HTTP ${res.status}` };
    }
    // A server that ignores Range sends the whole file again
    const from = res.status === 206 ? start : 0;
    const { received, total } = await receive(res, part, from, options);
    if (total !== null && received < total)
      return { ok: false, code: "download_interrupted", received, reason: "connection closed early" };
  } catch (error) {
    if (isDiskFull(error)) return { ok: false, code: "disk_full" };
    const received = existsSync(part) ? statSync(part).size : 0;
    return { ok: false, code: "download_interrupted", received, reason: (error as Error).message };
  }
  const actual = await sha256(part);
  rmSync(sourceOf(part), { force: true });
  if (options.digest?.startsWith("sha256:") && options.digest.toLowerCase() !== actual) {
    rmSync(part, { force: true });
    return { ok: false, code: "checksum_mismatch", expected: options.digest, actual };
  }
  renameSync(part, file);
  return { ok: true, digest: actual, size: statSync(file).size };
}
