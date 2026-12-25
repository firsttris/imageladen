import { existsSync } from "node:fs";
import { dirname } from "node:path";
import type { Asset, Release } from "../../shared/github.ts";
import type { InstalledApp } from "../../shared/installed.ts";
import { isRolling } from "../../shared/tag.ts";
import { hasRoom } from "../files.ts";
import type { Fetcher } from "../github/http.ts";
import { deltaDownload, deltaPartOf } from "./delta/index.ts";
import { type DownloadOptions, type DownloadResult, download, partSize } from "./download.ts";

type Wanted = { id: string; asset: Asset; release: Release; file: string };

type Options = {
  fetcher?: Fetcher;
  signal?: AbortSignal;
  onProgress: (received: number, total: number | null) => void;
};

/** What putting the file together from the installed version takes; undefined when the release does not allow it */
function deltaOf({ id, asset, release, file }: Wanted, installed: InstalledApp | undefined) {
  const old = installed?.versions.find((version) => version.version === installed.activeVersion);
  const control = release.assets.find((item) => item.name === `${asset.name}.zsync`);
  const digest = asset.digest?.startsWith("sha256:") ? asset.digest : undefined;
  // A part from an earlier try is further along than starting over
  if (!old || !control || !digest || asset.size === null || existsSync(`${file}.part`)) return undefined;
  const part = deltaPartOf(dirname(file), id);
  return { old: old.file, url: asset.url, controlUrl: control.url, file, part, size: asset.size, digest };
}

const RETRIES = 5;
const PAUSE_MS = 1000;

/** Goes on where a connection broke off, as long as each try brings something: Wi-Fi comes back, no network does not */
async function downloadOn(options: DownloadOptions, tries = RETRIES, before = 0): Promise<DownloadResult> {
  const result = await download(options);
  if (result.ok || result.code !== "download_interrupted" || result.status !== undefined) return result;
  if (tries === 0 || result.received <= before || options.signal?.aborted) return result;
  await new Promise((resolve) => setTimeout(resolve, PAUSE_MS));
  return downloadOn(options, tries - 1, result.received);
}

/** The file of a release: only what the installed version lacks when that is possible, else all of it */
export async function fetchFile(
  wanted: Wanted,
  installed: InstalledApp | undefined,
  { fetcher = fetch, ...options }: Options,
): Promise<DownloadResult> {
  const { asset, file, release } = wanted;
  // Every build of a rolling release has the same address: a part belongs to one digest, and without one only to
  // this download
  const source = isRolling(release.tag) ? `${asset.url}#${asset.digest ?? Date.now()}` : asset.url;
  const part = partSize(`${file}.part`, source);
  if (asset.size !== null && !hasRoom(dirname(file), asset.size - part))
    return { ok: false, code: "disk_full" };
  const delta = deltaOf(wanted, installed);
  const result = delta && (await deltaDownload({ ...delta, ...options, fetcher }));
  if (result) return { ok: true, ...result };
  if (options.signal?.aborted)
    return { ok: false, code: "download_interrupted", received: 0, reason: "cancelled" };
  return downloadOn(
    { url: asset.url, file, digest: asset.digest, size: asset.size, source, ...options, fetcher },
    RETRIES,
    part,
  );
}
