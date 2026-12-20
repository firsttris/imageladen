import type { Db } from "../db/client.ts";
import { storedToken } from "../settings/index.ts";
import { type Endpoints, endpointsFrom } from "./endpoints.ts";
import type { Fetcher } from "./http.ts";

/** What the github module needs from its surroundings */
export type GithubContext = {
  db: Db;
  endpoints: Endpoints;
  fetcher?: Fetcher;
  /** The optional token: IMAGELADEN_GITHUB_TOKEN, else the `githubToken` setting */
  token: () => string | undefined;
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
  db,
  endpoints: endpointsFrom(env),
  fetcher,
  token: () => env.IMAGELADEN_GITHUB_TOKEN || storedToken(db),
});
