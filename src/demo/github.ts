import type { GithubContext } from "../../server/github/context.ts";
import { endpointsFrom } from "../../server/github/endpoints.ts";
import type { Fetcher, HttpCache } from "../../server/github/http.ts";

/** Answers kept for the visit; the browser's own HTTP cache does the rest */
export const memoryCache = (): HttpCache => {
  const entries = new Map<string, { etag: string | null; body: string; fetchedAt: number }>();
  return { get: (url) => entries.get(url), put: (url, entry) => entries.set(url, entry) };
};

/**
 * Requests from the page straight to GitHub. Headers a browser would have to ask about first (CORS preflight),
 * such as the user agent, are left out; the browser sends conditional requests on its own.
 */
const browserFetcher =
  (fetcher: Fetcher): Fetcher =>
  (url, init) => {
    const headers = Object.fromEntries(
      Object.entries((init?.headers ?? {}) as Record<string, string>).filter(
        ([name]) => !["user-agent", "if-none-match"].includes(name.toLowerCase()),
      ),
    );
    return fetcher(url, { ...init, headers });
  };

/** The github module of the service, run in the page without a token: 60 API requests an hour per visitor */
export const demoGithub = (
  fetcher: Fetcher,
  env: Record<string, string | undefined> = {},
): GithubContext => ({
  cache: memoryCache(),
  endpoints: endpointsFrom(env),
  fetcher: browserFetcher(fetcher),
  token: () => undefined,
});
