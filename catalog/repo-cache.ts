import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import { type FetchLike, fetchBatch, type RepoInfo } from "./github.ts";

/**
 * Repository data kept between nightly runs; only entries older than a week are fetched again
 * (PLAN.md, "Scale of the build"). `null` remembers a repository that does not exist.
 */
export type RepoCache = Record<string, { info: RepoInfo | null; fetchedAt: string }>;

export const MAX_AGE_DAYS = 7;
const DAY = 24 * 60 * 60 * 1000;

export const loadCache = (path: string): RepoCache =>
  existsSync(path) ? (JSON.parse(readFileSync(path, "utf8")) as RepoCache) : {};

export function saveCache(path: string, cache: RepoCache): void {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, JSON.stringify(cache));
}

export const isStale = (cache: RepoCache, repo: string, now: Date, maxAgeDays = MAX_AGE_DAYS): boolean => {
  const hit = cache[repo.toLowerCase()];
  return !hit || now.getTime() - new Date(hit.fetchedAt).getTime() > maxAgeDays * DAY;
};

export type RefreshOptions = {
  token: string;
  batchSize?: number;
  /** Stop before the GraphQL points left fall below this, so the next night continues */
  reserve?: number;
  fetcher?: FetchLike;
  now?: () => Date;
  log?: (line: string) => void;
};

/** Fetches the stale repositories in batches, oldest data first; returns the updated cache and the count fetched */
export async function refreshCache(
  cache: RepoCache,
  repos: string[],
  { token, batchSize = 40, reserve = 50, fetcher, now = () => new Date(), log = () => {} }: RefreshOptions,
): Promise<{ cache: RepoCache; fetched: number }> {
  const stale = [...new Set(repos.map((repo) => repo.toLowerCase()))]
    .filter((repo) => isStale(cache, repo, now()))
    .toSorted((a, b) => (cache[a]?.fetchedAt ?? "").localeCompare(cache[b]?.fetchedAt ?? ""));
  const batches = Array.from({ length: Math.ceil(stale.length / batchSize) }, (_, i) =>
    stale.slice(i * batchSize, (i + 1) * batchSize),
  );
  const next: RepoCache = { ...cache };
  const state = { fetched: 0, stopped: false };
  for (const batch of batches) {
    if (state.stopped) break;
    const result = await fetchBatch(batch, token, fetcher, () => now().toISOString());
    for (const [repo, info] of result.infos) next[repo] = { info, fetchedAt: now().toISOString() };
    state.fetched += batch.length;
    log(`github: ${state.fetched}/${stale.length} repositories, ${result.remaining ?? "?"} points left`);
    if (result.remaining !== undefined && result.remaining < reserve) state.stopped = true;
  }
  return { cache: next, fetched: state.fetched };
}
