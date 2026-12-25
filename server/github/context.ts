import type { Db } from "../db/client.ts";
import { isRefused, setRefused, storedToken } from "../settings/index.ts";
import { type Endpoints, endpointsFrom } from "./endpoints.ts";
import type { Fetcher, HttpCache } from "./http.ts";
import { sqliteCache } from "./sqlite-cache.ts";

/** What the github module needs from its surroundings */
export type GithubContext = {
  cache: HttpCache;
  endpoints: Endpoints;
  fetcher?: Fetcher;
  /** The optional token: IMAGELADEN_GITHUB_TOKEN, else the `githubToken` setting; the first that is not refused */
  token: () => string | undefined;
  /** On the command line: answers from before are asked for again, as a command is about how things are now */
  startedAt?: number;
  /** Called when GitHub does not accept the token any more */
  refuseToken?: (token: string) => void;
};

/** Failures of the module, as error codes of the API and the command line */
export type GithubFailure =
  | { code: "not_found" }
  | { code: "rate_limited"; reset?: string }
  | { code: "github_unavailable"; reason: string };

export type GithubResult<T> = { ok: true; value: T } | ({ ok: false } & GithubFailure);

export const createGithubContext = (
  db: Db,
  env: Record<string, string | undefined> = process.env,
  fetcher?: Fetcher,
): GithubContext => ({
  cache: sqliteCache(db),
  endpoints: endpointsFrom(env),
  fetcher,
  // One GitHub refused is worse than none: without a token the feed comes first, and requests still work
  token: () =>
    [env.IMAGELADEN_GITHUB_TOKEN, storedToken(db)].find((token) => token && !isRefused(db, token)) ||
    undefined,
  refuseToken: (token) => setRefused(db, token, true),
});
