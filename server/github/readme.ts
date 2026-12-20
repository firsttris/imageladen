import type { Readme } from "../../shared/github.ts";
import type { GithubContext, GithubResult } from "./context.ts";
import { cachedBody, cachedGet } from "./http.ts";
import { renderReadme } from "./render.ts";

/** The parts of a catalog entry that say where its README is */
export type ReadmeSource = { repo: string; defaultBranch: string; readmePath: string | null };

const encodePath = (path: string) => path.split("/").map(encodeURIComponent).join("/");

/**
 * The README of a repository, rendered for the detail page. It comes from raw.githubusercontent.com, not from the
 * API, so it costs nothing of the rate limit (PLAN.md, "Handling the GitHub rate limit"). Without a README the
 * result is empty; when GitHub cannot be reached the last copy is shown.
 */
export async function fetchReadme(gh: GithubContext, source: ReadmeSource): Promise<GithubResult<Readme>> {
  const { endpoints, db, fetcher } = gh;
  const path = source.readmePath ?? "README.md";
  const branch = source.defaultBranch;
  const url = `${endpoints.raw}/${source.repo}/${encodePath(branch)}/${encodePath(path)}`;
  const page = `${endpoints.web}/${source.repo}${source.readmePath ? `/blob/${branch}/${encodePath(path)}` : ""}`;
  const location = { repo: source.repo, branch, path, endpoints };
  const got = await cachedGet(url, { db, fetcher });
  if (got.ok) return { ok: true, value: { ...renderReadme(got.body, location), url: page } };
  if (got.status === 404) return { ok: true, value: { html: "", images: [], url: page } };
  const stale = cachedBody(db, url);
  if (stale !== undefined) return { ok: true, value: { ...renderReadme(stale, location), url: page } };
  return { ok: false, code: "github_unavailable", reason: got.error ?? `HTTP ${got.status}` };
}
