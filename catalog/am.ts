/**
 * The AM catalog (ivan-hc/AM): the list `programs/x86_64-appimages` with one line per app,
 * `◆ name : description`, and one install script per app in `programs/x86_64/<name>`.
 */

export type AmApp = { id: string; summary: string };

const LINE = /^◆\s+(\S+)\s+:\s?(.*)$/;

export function parseAmList(text: string): AmApp[] {
  return text.split("\n").flatMap((line) => {
    const match = LINE.exec(line.trim());
    if (!match) return [];
    const [, id = "", summary = ""] = match;
    return [{ id, summary: summary.trim() }];
  });
}

const OWNER_REPO = /^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/;
const GITHUB_URL =
  /^https?:\/\/(?:www\.)?github\.com\/([A-Za-z0-9_.-]+)\/([A-Za-z0-9_.-]+?)(?:\.git)?(?:[/#?].*)?$/;
const API_URL = /api\.github\.com\/repos\/([A-Za-z0-9_.-]+)\/([A-Za-z0-9_.-]+)\/releases/;

const cleanRepo = (owner: string, repo: string) => `${owner}/${repo.replace(/\.git$/, "")}`;

/** `owner/repo` from a SITE value: plain, or a github.com URL */
export function repoFromSite(site: string): string | undefined {
  if (OWNER_REPO.test(site)) return cleanRepo(...(site.split("/") as [string, string]));
  const match = GITHUB_URL.exec(site);
  return match ? cleanRepo(match[1] ?? "", match[2] ?? "") : undefined;
}

/**
 * The GitHub repository of an install script: `SITE="owner/repo"` at the top (quoted either way, sometimes a
 * github.com URL). When SITE is a website, the releases the script downloads from (`api.github.com/repos/…`)
 * name the repository instead.
 */
export function repoFromScript(script: string): string | undefined {
  const site = /^SITE=(["']?)(.*?)\1\s*$/m.exec(script)?.[2];
  const fromSite = site === undefined ? undefined : repoFromSite(site.trim());
  if (fromSite) return fromSite;
  const api = API_URL.exec(script);
  return api ? cleanRepo(api[1] ?? "", api[2] ?? "") : undefined;
}
