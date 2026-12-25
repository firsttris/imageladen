import type { Db } from "../db/client.ts";
import { setRefused } from "../settings/index.ts";
import { apiHeaders } from "./api.ts";
import type { GithubContext } from "./context.ts";

/** Whether GitHub refuses a token; "Get rate limit status" costs nothing. False when GitHub cannot be asked */
async function isTokenRefused(gh: GithubContext, token: string): Promise<boolean> {
  try {
    const res = await (gh.fetcher ?? fetch)(`${gh.endpoints.api}/rate_limit`, {
      headers: { "user-agent": "imageladen", ...apiHeaders(token) },
      signal: AbortSignal.timeout(10_000),
    });
    await res.body?.cancel();
    return res.status === 401;
  } catch {
    return false;
  }
}

/**
 * Whether GitHub refuses the token a change of the settings brings; it is then not stored, so nobody finds out weeks
 * later. One that cannot be checked now counts as good
 */
export async function bringsRefusedToken(
  { github, db }: { github: GithubContext; db: Db },
  { githubToken }: { githubToken?: string | null },
): Promise<boolean> {
  if (!githubToken) return false;
  if (await isTokenRefused(github, githubToken)) return true;
  setRefused(db, githubToken, false);
  return false;
}
