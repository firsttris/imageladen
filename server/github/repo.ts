import { z } from "zod";
import { apiGet, failureOf } from "./api.ts";
import type { GithubContext, GithubResult } from "./context.ts";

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
  const got = await apiGet(gh, `${gh.endpoints.api}/repos/${repo}`);
  if (!got.ok) return { ok: false, ...(got.status === 404 ? { code: "not_found" } : failureOf(got)) };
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
