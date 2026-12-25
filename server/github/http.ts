/**
 * GET with an ETag cache (SQLite in the service, server/github/sqlite-cache.ts; memory in the demo). An answer of 304 gives the cached body; with a token GitHub does not count
 * it against the rate limit (without a token it does, PLAN.md "Handling the GitHub rate limit").
 */
export type Fetcher = (url: string, init?: RequestInit) => Promise<Response>;

export type Got =
  | { ok: true; body: string; fromCache: boolean }
  | { ok: false; status: number; headers: Headers; error?: string };

/** Where answers are kept with their ETag; passed in, so the module also runs in the browser (the demo) */
export type HttpCache = {
  get: (url: string) => { etag: string | null; body: string; fetchedAt: number } | undefined;
  put: (url: string, entry: { etag: string | null; body: string; fetchedAt: number }) => void;
};

export type GetOptions = {
  cache: HttpCache;
  fetcher?: Fetcher;
  headers?: Record<string, string>;
  now?: () => number;
};

/** For an answer with its body: a connection that never says anything would hold up the interface for minutes */
const TIMEOUT_MS = 20_000;

export async function cachedGet(
  url: string,
  { cache, fetcher = fetch, headers = {}, now = Date.now }: GetOptions,
): Promise<Got> {
  const cached = cache.get(url);
  const conditional: Record<string, string> = cached?.etag ? { "if-none-match": cached.etag } : {};
  const answer = await ask(fetcher, url, { "user-agent": "imageladen", ...headers, ...conditional });
  if (answer instanceof Error) return { ok: false, status: 0, headers: new Headers(), error: answer.message };
  const { res, body } = answer;
  if (res.status === 304 && cached) {
    // Still in use: the time says when it was last asked for, by which old answers are dropped (housekeeping.ts)
    cache.put(url, { etag: cached.etag, body: cached.body, fetchedAt: now() });
    return { ok: true, body: cached.body, fromCache: true };
  }
  if (!res.ok) return { ok: false, status: res.status, headers: res.headers };
  const etag = res.headers.get("etag");
  cache.put(url, { etag, body, fetchedAt: now() });
  return { ok: true, body, fromCache: false };
}

/** The answer with its text, as the connection can also break in the middle of that */
async function ask(fetcher: Fetcher, url: string, headers: Record<string, string>) {
  try {
    const res = await fetcher(url, { headers, signal: AbortSignal.timeout(TIMEOUT_MS) });
    return { res, body: await res.text() };
  } catch (error) {
    return error instanceof Error ? error : new Error(String(error));
  }
}

/** The last good answer, for when GitHub cannot be reached */
export const cachedBody = (cache: HttpCache, url: string): string | undefined => cache.get(url)?.body;

/** GitHub's answer when the rate limit is used up: 403 or 429 with no requests left */
export const isRateLimited = (status: number, headers: Headers): boolean =>
  (status === 403 || status === 429) && (headers.get("x-ratelimit-remaining") === "0" || status === 429);

export const resetOf = (headers: Headers): string | undefined => {
  const reset = Number(headers.get("x-ratelimit-reset"));
  return reset > 0 ? new Date(reset * 1000).toISOString() : undefined;
};
