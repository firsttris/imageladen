import { existsSync } from "node:fs";
import { dirname } from "node:path";
import type { Asset, Release } from "../../shared/github.ts";
import type { InstalledApp } from "../../shared/installed.ts";
import type { Fetcher } from "../github/http.ts";
import { deltaDownload, deltaPartOf } from "./delta/index.ts";
import { type DownloadResult, download } from "./download.ts";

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

/** The file of a release: only what the installed version lacks when that is possible, else all of it */
export async function fetchFile(
  wanted: Wanted,
  installed: InstalledApp | undefined,
  { fetcher = fetch, ...options }: Options,
): Promise<DownloadResult> {
  const delta = deltaOf(wanted, installed);
  const result = delta && (await deltaDownload({ ...delta, ...options, fetcher }));
  if (result) return { ok: true, ...result };
  if (options.signal?.aborted)
    return { ok: false, code: "download_interrupted", received: 0, reason: "cancelled" };
  const { asset, file } = wanted;
  return download({ url: asset.url, file, digest: asset.digest, ...options, fetcher });
}
