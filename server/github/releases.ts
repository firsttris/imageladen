import { z } from "zod";
import type { Release, ReleasesResult } from "../../shared/github.ts";
import type { GithubContext, GithubResult } from "./context.ts";
import { cachedBody, cachedGet, isRateLimited, resetOf } from "./http.ts";
import { renderNotes } from "./render.ts";
import { decode, field, htmlToText } from "./text.ts";

/** Releases per page of "List releases"; the install flow reads the first page, a digest search a few more */
export const PER_PAGE = 20;

const releasesUrl = (gh: GithubContext, repo: string, page = 1) =>
  `${gh.endpoints.api}/repos/${repo}/releases?per_page=${PER_PAGE}${page > 1 ? `&page=${page}` : ""}`;

const apiHeaders = (gh: GithubContext): Record<string, string> => {
  const token = gh.token();
  return {
    accept: "application/vnd.github+json",
    "x-github-api-version": "2022-11-28",
    ...(token ? { authorization: `Bearer ${token}` } : {}),
  };
};

/** The fields of GitHub's release object that Imageladen reads (REST "List releases") */
const apiReleaseSchema = z.object({
  tag_name: z.string(),
  name: z.string().nullable(),
  published_at: z.string().nullable(),
  prerelease: z.boolean(),
  draft: z.boolean(),
  body: z.string().nullable(),
  html_url: z.string(),
  assets: z.array(
    z.object({
      name: z.string(),
      size: z.number(),
      browser_download_url: z.string(),
      digest: z.string().nullable().optional(),
    }),
  ),
});
const apiReleasesSchema = z.array(apiReleaseSchema);

const location = (gh: GithubContext, repo: string, tag: string) => ({
  repo,
  branch: tag,
  path: "README.md",
  endpoints: gh.endpoints,
});

/** The API answer as releases, drafts left out; undefined when it is not what GitHub documents */
export function parseApiReleases(gh: GithubContext, repo: string, body: string): Release[] | undefined {
  const parsed = (() => {
    try {
      return apiReleasesSchema.safeParse(JSON.parse(body));
    } catch {
      return undefined;
    }
  })();
  if (!parsed?.success) return undefined;
  return parsed.data
    .filter((release) => !release.draft)
    .map((release) => ({
      tag: release.tag_name,
      name: release.name || release.tag_name,
      publishedAt: release.published_at,
      prerelease: release.prerelease,
      notes: release.body ?? "",
      notesHtml: renderNotes(release.body ?? "", "markdown", location(gh, repo, release.tag_name)),
      url: release.html_url,
      assets: release.assets.map((asset) => ({
        name: asset.name,
        size: asset.size,
        url: asset.browser_download_url,
        digest: asset.digest ?? null,
      })),
    }));
}

/**
 * The releases.atom feed of a repository (github.com/<owner>/<repo>/releases.atom): versions and notes, but no
 * files. The tag is the last part of the entry's link, as the feed's title is the release name.
 */
export function parseFeed(gh: GithubContext, repo: string, xml: string): Release[] {
  return [...xml.matchAll(/<entry>([\s\S]*?)<\/entry>/g)].flatMap(([, entry = ""]) => {
    const href =
      /<link[^>]*rel="alternate"[^>]*href="([^"]+)"/.exec(entry)?.[1] ??
      /<link[^>]*href="([^"]+)"/.exec(entry)?.[1];
    const tagPart = href ? decode(href).split("/releases/tag/")[1] : undefined;
    if (!href || !tagPart) return [];
    const tag = decodeURIComponent(tagPart);
    const html = decode(field(entry, "content") ?? "");
    return [
      {
        tag,
        name: decode(field(entry, "title") ?? tag).trim() || tag,
        publishedAt: field(entry, "updated")?.trim() ?? null,
        prerelease: false,
        notes: htmlToText(html),
        notesHtml: renderNotes(html, "html", location(gh, repo, tag)),
        url: decode(href),
        assets: [],
      },
    ];
  });
}

/**
 * Only the feed, which costs no API request: the daily update check without a token reads it first (PLAN.md,
 * "Handling the GitHub rate limit"). Undefined when it cannot be read.
 */
export async function fetchFeed(gh: GithubContext, repo: string): Promise<Release[] | undefined> {
  const feed = await cachedGet(`${gh.endpoints.web}/${repo}/releases.atom`, {
    cache: gh.cache,
    fetcher: gh.fetcher,
  });
  return feed.ok ? parseFeed(gh, repo, feed.body) : undefined;
}

/**
 * The releases of a repository: one API request with ETag. When the rate limit is used up, or GitHub cannot be
 * reached, the Atom feed stands in, then the last API answer (PLAN.md, "Handling the GitHub rate limit").
 */
export async function fetchReleases(gh: GithubContext, repo: string): Promise<GithubResult<ReleasesResult>> {
  const { cache, fetcher, endpoints } = gh;
  const url = releasesUrl(gh, repo);
  const got = await cachedGet(url, { cache, fetcher, headers: apiHeaders(gh) });
  if (got.ok) {
    const releases = parseApiReleases(gh, repo, got.body);
    if (releases) return { ok: true, value: { source: "api", releases } };
    return { ok: false, code: "github_unavailable", reason: "unexpected answer from the GitHub API" };
  }
  if (got.status === 404) return { ok: false, code: "not_found" };
  const feed = await cachedGet(`${endpoints.web}/${repo}/releases.atom`, { cache, fetcher });
  if (feed.ok) return { ok: true, value: { source: "feed", releases: parseFeed(gh, repo, feed.body) } };
  const stale = cachedBody(cache, url);
  const releases = stale === undefined ? undefined : parseApiReleases(gh, repo, stale);
  if (releases) return { ok: true, value: { source: "api", releases } };
  return isRateLimited(got.status, got.headers)
    ? { ok: false, code: "rate_limited", reset: resetOf(got.headers) }
    : { ok: false, code: "github_unavailable", reason: got.error ?? `HTTP ${got.status}` };
}

/**
 * A further page of "List releases" (`page` from 2), from the API only and with ETag: undefined when it cannot be
 * read. Only the digest search reads these, a few at most (PLAN.md, "Recognising an AppImage by its digest").
 */
export async function fetchReleasePage(
  gh: GithubContext,
  repo: string,
  page: number,
): Promise<Release[] | undefined> {
  const got = await cachedGet(releasesUrl(gh, repo, page), {
    cache: gh.cache,
    fetcher: gh.fetcher,
    headers: apiHeaders(gh),
  });
  return got.ok ? parseApiReleases(gh, repo, got.body) : undefined;
}
