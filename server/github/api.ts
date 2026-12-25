import type { GithubContext, GithubFailure } from "./context.ts";
import { cachedGet, type Got, isRateLimited, resetOf } from "./http.ts";

/** Requests to the GitHub REST API, shared by what asks for releases and repositories */

export const apiHeaders = (token?: string): Record<string, string> => ({
  accept: "application/vnd.github+json",
  "x-github-api-version": "2022-11-28",
  ...(token ? { authorization: `Bearer ${token}` } : {}),
});

/**
 * A GET with the token where there is one. A token GitHub refuses (401: expired or revoked) must not take away what
 * works without one, so the request is repeated without it, and the token is not used again (`refuseToken`).
 */
export async function apiGet(gh: GithubContext, url: string): Promise<Got> {
  const { cache, fetcher } = gh;
  const token = gh.token();
  const got = await cachedGet(url, { cache, fetcher, headers: apiHeaders(token) });
  if (got.ok || got.status !== 401 || !token) return got;
  gh.refuseToken?.(token);
  return cachedGet(url, { cache, fetcher, headers: apiHeaders() });
}

/** What an answer that brought nothing means */
export const failureOf = (got: Extract<Got, { ok: false }>): GithubFailure =>
  isRateLimited(got.status, got.headers)
    ? { code: "rate_limited", reset: resetOf(got.headers) }
    : { code: "github_unavailable", reason: got.error ?? `HTTP ${got.status}` };
