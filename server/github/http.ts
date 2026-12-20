import { eq } from "drizzle-orm";
import type { Db } from "../db/client.ts";
import { httpCache } from "../db/schema.ts";

/**
 * GET with an ETag cache in SQLite. An answer of 304 gives the cached body; with a token GitHub does not count
 * it against the rate limit (without a token it does, PLAN.md "Handling the GitHub rate limit").
 */
export type Fetcher = (url: string, init?: RequestInit) => Promise<Response>;

export type Got =
  | { ok: true; body: string; fromCache: boolean }
  | { ok: false; status: number; headers: Headers; error?: string };

export type GetOptions = { db: Db; fetcher?: Fetcher; headers?: Record<string, string>; now?: () => number };

export async function cachedGet(
  url: string,
  { db, fetcher = fetch, headers = {}, now = Date.now }: GetOptions,
): Promise<Got> {
  const cached = db.select().from(httpCache).where(eq(httpCache.url, url)).get();
  const conditional: Record<string, string> = cached?.etag ? { "if-none-match": cached.etag } : {};
  const res = await fetcher(url, {
    headers: { "user-agent": "imageladen", ...headers, ...conditional },
  }).catch((error: Error) => error);
  if (res instanceof Error) return { ok: false, status: 0, headers: new Headers(), error: res.message };
  if (res.status === 304 && cached) return { ok: true, body: cached.body, fromCache: true };
  if (!res.ok) return { ok: false, status: res.status, headers: res.headers };
  const body = await res.text();
  const etag = res.headers.get("etag");
  db.insert(httpCache)
    .values({ url, etag, body, fetchedAt: now() })
    .onConflictDoUpdate({ target: httpCache.url, set: { etag, body, fetchedAt: now() } })
    .run();
  return { ok: true, body, fromCache: false };
}

/** The last good answer, for when GitHub cannot be reached */
export const cachedBody = (db: Db, url: string): string | undefined =>
  db.select({ body: httpCache.body }).from(httpCache).where(eq(httpCache.url, url)).get()?.body;

/** GitHub's answer when the rate limit is used up: 403 or 429 with no requests left */
export const isRateLimited = (status: number, headers: Headers): boolean =>
  (status === 403 || status === 429) && (headers.get("x-ratelimit-remaining") === "0" || status === 429);

export const resetOf = (headers: Headers): string | undefined => {
  const reset = Number(headers.get("x-ratelimit-reset"));
  return reset > 0 ? new Date(reset * 1000).toISOString() : undefined;
};
