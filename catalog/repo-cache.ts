import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import { type BatchResult, type FetchLike, fetchBatch, type RepoInfo } from "./github.ts";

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
  // Data fetched before the creation date was asked for is fetched again, for "New" and "Trending"
  const lacksCreated = hit?.info !== null && hit?.info !== undefined && hit.info.createdAt === undefined;
  return !hit || lacksCreated || now.getTime() - new Date(hit.fetchedAt).getTime() > maxAgeDays * DAY;
};

export type RefreshOptions = {
  token: string;
  batchSize?: number;
  /** Batches in flight at once */
  concurrency?: number;
  /** Stop before the GraphQL points left fall below this, so the next night continues */
  reserve?: number;
  /** Stop starting new batches after this many milliseconds, so the job ends in time and keeps what it has */
  budgetMs?: number;
  retries?: number;
  fetcher?: FetchLike;
  now?: () => Date;
  sleep?: (ms: number) => Promise<void>;
  log?: (line: string) => void;
  /** Called every few batches with the cache so far, to save progress */
  checkpoint?: (cache: RepoCache) => void;
};

type Fetcher = (repos: string[]) => Promise<BatchResult>;

/**
 * GitHub answers a large query now and then with a 502 or `null`. Such a batch is tried again after a pause,
 * then split in halves; a single repository that keeps failing is skipped for this run (and tried next night).
 */
async function fetchResilient(
  repos: string[],
  fetchOnce: Fetcher,
  retries: number,
  sleep: (ms: number) => Promise<void>,
  log: (line: string) => void,
): Promise<BatchResult> {
  const attempt = async (left: number): Promise<BatchResult | Error> => {
    try {
      return await fetchOnce(repos);
    } catch (error) {
      if (left <= 0) return error as Error;
      await sleep(2000 * (retries - left + 1));
      return attempt(left - 1);
    }
  };
  const result = await attempt(retries);
  if (!(result instanceof Error)) return result;
  if (repos.length === 1) {
    log(`github: skipping ${repos[0]}: ${result.message}`);
    return { infos: new Map(), remaining: undefined };
  }
  const middle = Math.ceil(repos.length / 2);
  const halves = [repos.slice(0, middle), repos.slice(middle)];
  const results = [];
  for (const half of halves) results.push(await fetchResilient(half, fetchOnce, retries, sleep, log));
  return {
    infos: new Map(results.flatMap((r) => [...r.infos])),
    remaining: results.map((r) => r.remaining).findLast((remaining) => remaining !== undefined),
  };
}

/** Fetches the stale repositories in batches, oldest data first; returns the updated cache and the count fetched */
export async function refreshCache(
  cache: RepoCache,
  repos: string[],
  {
    token,
    batchSize = 40,
    concurrency = 3,
    reserve = 50,
    budgetMs = Number.POSITIVE_INFINITY,
    retries = 2,
    fetcher,
    now = () => new Date(),
    sleep = (ms) => Bun.sleep(ms),
    log = () => {},
    checkpoint = () => {},
  }: RefreshOptions,
): Promise<{ cache: RepoCache; fetched: number }> {
  const started = Date.now();
  const stale = [...new Set(repos.map((repo) => repo.toLowerCase()))]
    .filter((repo) => isStale(cache, repo, now()))
    .toSorted((a, b) => (cache[a]?.fetchedAt ?? "").localeCompare(cache[b]?.fetchedAt ?? ""));
  const queue = Array.from({ length: Math.ceil(stale.length / batchSize) }, (_, i) =>
    stale.slice(i * batchSize, (i + 1) * batchSize),
  );
  const next: RepoCache = { ...cache };
  const state = { fetched: 0, batches: 0, stopped: false };
  const fetchOnce: Fetcher = (batch) => fetchBatch(batch, token, fetcher, () => now().toISOString());
  const worker = async (): Promise<void> => {
    const batch = queue.shift();
    if (batch === undefined || state.stopped) return;
    if (Date.now() - started > budgetMs) {
      state.stopped = true;
      log("github: time budget used up, the rest follows next run");
      return;
    }
    const result = await fetchResilient(batch, fetchOnce, retries, sleep, log);
    for (const [repo, info] of result.infos) next[repo] = { info, fetchedAt: now().toISOString() };
    state.fetched += result.infos.size;
    state.batches += 1;
    log(`github: ${state.fetched}/${stale.length} repositories, ${result.remaining ?? "?"} points left`);
    if (state.batches % 10 === 0) checkpoint(next);
    if (result.remaining !== undefined && result.remaining < reserve) state.stopped = true;
    return worker();
  };
  await Promise.all(Array.from({ length: concurrency }, worker));
  return { cache: next, fetched: state.fetched };
}
