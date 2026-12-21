import { z } from "zod";
import type { GithubContext, GithubResult } from "./context.ts";
import { cachedGet, isRateLimited, resetOf } from "./http.ts";

/** The fields of GitHub's repository object Imageladen reads (REST "Get a repository") */
const apiRepoSchema = z.object({
  full_name: z.string(),
  description: z.string().nullable(),
  stargazers_count: z.number(),
  default_branch: z.string(),
  archived: z.boolean().optional(),
});

export type RepoInfo = {
  repo: string;
  description: string | null;
  stars: number;
  defaultBranch: string;
  archived: boolean;
};

/** A repository outside the catalog, for "Add from GitHub": one API request, cached with its ETag */
export async function fetchRepo(gh: GithubContext, repo: string): Promise<GithubResult<RepoInfo>> {
  const token = gh.token();
  const got = await cachedGet(`${gh.endpoints.api}/repos/${repo}`, {
    cache: gh.cache,
    fetcher: gh.fetcher,
    headers: {
      accept: "application/vnd.github+json",
      "x-github-api-version": "2022-11-28",
      ...(token ? { authorization: `Bearer ${token}` } : {}),
    },
  });
  if (!got.ok) {
    if (got.status === 404) return { ok: false, code: "not_found" };
    return isRateLimited(got.status, got.headers)
      ? { ok: false, code: "rate_limited", reset: resetOf(got.headers) }
      : { ok: false, code: "github_unavailable", reason: got.error ?? `HTTP ${got.status}` };
  }
  const parsed = (() => {
    try {
      return apiRepoSchema.safeParse(JSON.parse(got.body));
    } catch {
      return undefined;
    }
  })();
  if (!parsed?.success)
    return { ok: false, code: "github_unavailable", reason: "unexpected answer from the GitHub API" };
  const value = parsed.data;
  return {
    ok: true,
    value: {
      repo: value.full_name,
      description: value.description,
      stars: value.stargazers_count,
      defaultBranch: value.default_branch,
      archived: value.archived ?? false,
    },
  };
}
