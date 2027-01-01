import { z } from "zod";
import type { Release, ReleasesResult } from "../../shared/github.ts";
import { apiGet, failureOf } from "./api.ts";
import type { GithubContext, GithubFailure, GithubResult } from "./context.ts";
import { cachedBody, cachedGet } from "./http.ts";
import { decode, decodeEscapes, field, htmlToText } from "./text.ts";

/** Releases per page of "List releases"; the install flow reads the first page, a digest search a few more */
export const PER_PAGE = 20;

const releasesUrl = (gh: GithubContext, repo: string, page = 1) =>
  `${gh.endpoints.api}/repos/${repo}/releases?per_page=${PER_PAGE}${page > 1 ? `&page=${page}` : ""}`;

const latestUrl = (gh: GithubContext, repo: string) => `${gh.endpoints.api}/repos/${repo}/releases/latest`;

/** The fields of GitHub's release object that Imageladen reads (REST "List releases") */
const apiReleaseSchema = z.object({
  tag_name: z.string(),
  name: z.string().nullable(),
  created_at: z.string().optional(),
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
export function parseApiReleases(body: string): Release[] | undefined {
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
 * Whether the order of "List releases" says nothing. GitHub sorts by `created_at`, the date of the tagged commit;
 * where every build tags the same commit (RPCS3/rpcs3-binaries-linux), it is the order of the tags' names, and the
 * newest release may be on any page.
 */
const isUnordered = (body: string): boolean => {
  const parsed = apiReleasesSchema.safeParse(JSON.parse(body));
  const dates = parsed.success ? parsed.data.map((release) => release.created_at) : [];
  return dates.length > 1 && dates[0] !== undefined && dates.every((date) => date === dates[0]);
};

const byDate = (a: Release, b: Release) => (b.publishedAt ?? "").localeCompare(a.publishedAt ?? "");

/** The list newest first: with the release GitHub calls the latest, when the order of the list says nothing */
const inOrder = (releases: Release[], latest: Release[] | undefined): Release[] => {
  const listed = new Set(releases.map((release) => release.tag));
  return [...(latest ?? []).filter((release) => !listed.has(release.tag)), ...releases].sort(byDate);
};

/** The same for a feed, which has no such date: several entries are newer than the one above them */
const MOVED = 3;
export const isJumbled = (feed: Release[]): boolean =>
  feed.filter((entry, i) => i > 0 && (entry.publishedAt ?? "") > (feed[i - 1]?.publishedAt ?? "")).length >=
  MOVED;

/** The feed has its notes as HTML */
type FeedRelease = Release & { html: string };

/**
 * The releases.atom feed of a repository (github.com/<owner>/<repo>/releases.atom): versions and notes, but no
 * files. The tag is the last part of the entry's link, as the feed's title is the release name.
 */
export function parseFeed(xml: string): FeedRelease[] {
  return [...xml.matchAll(/<entry>([\s\S]*?)<\/entry>/g)].flatMap(([, entry = ""]) => {
    const href =
      /<link[^>]*rel="alternate"[^>]*href="([^"]+)"/.exec(entry)?.[1] ??
      /<link[^>]*href="([^"]+)"/.exec(entry)?.[1];
    const tagPart = href ? decode(href).split("/releases/tag/")[1] : undefined;
    if (!href || !tagPart) return [];
    const tag = decodeEscapes(tagPart);
    const html = decode(field(entry, "content") ?? "");
    return [
      {
        tag,
        name: decode(field(entry, "title") ?? tag).trim() || tag,
        publishedAt: field(entry, "updated")?.trim() ?? null,
        prerelease: false,
        notes: htmlToText(html),
        html,
        url: decode(href),
        assets: [],
      },
    ];
  });
}

/** Answers this young are not asked for again: checking, planning and showing an app follow each other in seconds */
const FRESH_MS = 5 * 60 * 1000;

const freshBody = (
  { cache, startedAt = 0 }: GithubContext,
  url: string,
  maxAgeMs: number,
): string | undefined => {
  const cached = cache.get(url);
  const now = Date.now();
  const since = Math.max(startedAt, now - maxAgeMs);
  // Not from the future either: a clock set back since would keep the answer for as long
  return cached && cached.fetchedAt > since && cached.fetchedAt <= now ? cached.body : undefined;
};

export type ReleaseOptions = {
  /** How old an answer may be to be used without asking; 0 asks in any case, as a check the user starts does */
  maxAgeMs?: number;
  /** A tag known to exist: an answer from before it is not used without asking */
  tag?: string;
};

const feedUrl = (gh: GithubContext, repo: string) => `${gh.endpoints.web}/${repo}/releases.atom`;

/**
 * Only the feed, which costs no API request: the daily update check without a token reads it first (PLAN.md,
 * "Handling the GitHub rate limit"). Undefined when it cannot be read.
 */
export async function fetchFeed(
  gh: GithubContext,
  repo: string,
  { maxAgeMs = FRESH_MS }: ReleaseOptions = {},
): Promise<Release[] | undefined> {
  const url = feedUrl(gh, repo);
  const fresh = freshBody(gh, url, maxAgeMs);
  if (fresh !== undefined) return parseFeed(fresh);
  const feed = await cachedGet(url, { cache: gh.cache, fetcher: gh.fetcher });
  return feed.ok ? parseFeed(feed.body) : undefined;
}

export type FetchedReleases = {
  source: ReleasesResult["source"];
  releases: Release[];
  /** Why GitHub could not be asked, when these are the releases of its last answer: newer ones may be out */
  stale?: GithubFailure;
  /**
   * Why the API could not be asked, when the feed names no newer release: the list is right, but the files of a
   * rolling release may have been replaced since
   */
  unconfirmed?: GithubFailure;
  /** The releases with their notes rendered: only what shows them needs that, and it takes a while */
  shown: () => Promise<ReleasesResult>;
};

const fromApi = (gh: GithubContext, repo: string, releases: Release[], stale?: GithubFailure) => ({
  source: "api" as const,
  releases,
  ...(stale ? { stale } : {}),
  shown: async (): Promise<ReleasesResult> => {
    const { renderNotes } = await import("./render.ts");
    return {
      source: "api",
      releases: releases.map((release) => ({
        ...release,
        notesHtml: renderNotes(release.notes, "markdown", location(gh, repo, release.tag)),
      })),
    };
  },
});

const fromFeed = (gh: GithubContext, repo: string, releases: FeedRelease[]) => ({
  source: "feed" as const,
  releases,
  shown: async (): Promise<ReleasesResult> => {
    const { renderNotes } = await import("./render.ts");
    return {
      source: "feed",
      releases: releases.map(({ html, ...release }) => ({
        ...release,
        notesHtml: renderNotes(html, "html", location(gh, repo, release.tag)),
      })),
    };
  },
});

const APPIMAGE = /\.appimage$/i;

/**
 * Whether the last API answer still holds: the feed names nothing newer, and its newest release already had its
 * AppImage then. Many projects publish a release first and add the files minutes later
 */
const isCurrent = (last: Release[], listed: Release[]): boolean => {
  const newest = last.find((release) => !release.prerelease);
  const complete = newest?.assets.some((asset) => APPIMAGE.test(asset.name)) ?? false;
  return complete && last[0]?.tag === listed[0]?.tag;
};

/**
 * The releases of an API answer, newest first. `cached` takes the latest release from the last answer, too.
 * Undefined when the list cannot be read, or needs the latest release and that cannot be had.
 */
async function ordered(
  gh: GithubContext,
  repo: string,
  body: string,
  { cached = false } = {},
): Promise<Release[] | undefined> {
  const releases = parseApiReleases(body);
  if (!releases || !isUnordered(body)) return releases;
  const url = latestUrl(gh, repo);
  const got = cached ? undefined : await apiGet(gh, url);
  // 404: there are only pre-releases
  if (got && !got.ok && got.status === 404) return inOrder(releases, undefined);
  const latest = got?.ok ? got.body : cachedBody(gh.cache, url);
  return latest === undefined ? undefined : inOrder(releases, parseApiReleases(`[${latest}]`));
}

/**
 * The releases of a repository: one API request with ETag (two when the order of the list says nothing), none within five minutes of the last. When the rate
 * limit is used up, or GitHub cannot be reached, the Atom feed stands in, or the last API answer, which has the
 * files, as long as the feed names no newer release (PLAN.md, "Handling the GitHub rate limit").
 */
export async function fetchReleases(
  gh: GithubContext,
  repo: string,
  { maxAgeMs = FRESH_MS, tag }: ReleaseOptions = {},
): Promise<GithubResult<FetchedReleases>> {
  const url = releasesUrl(gh, repo);
  const fresh = await ordered(gh, repo, freshBody(gh, url, maxAgeMs) ?? "", { cached: true });
  if (fresh && (tag === undefined || fresh.some((release) => release.tag === tag)))
    return { ok: true, value: fromApi(gh, repo, fresh) };
  const got = await apiGet(gh, url);
  if (got.ok) {
    const releases = await ordered(gh, repo, got.body);
    if (releases) return { ok: true, value: fromApi(gh, repo, releases) };
    return { ok: false, code: "github_unavailable", reason: "unexpected answer from the GitHub API" };
  }
  if (got.status === 404) return { ok: false, code: "not_found" };
  const last = await ordered(gh, repo, cachedBody(gh.cache, url) ?? "", { cached: true });
  const feed = await cachedGet(feedUrl(gh, repo), { cache: gh.cache, fetcher: gh.fetcher });
  if (feed.ok) {
    const listed = parseFeed(feed.body);
    return {
      ok: true,
      value:
        last && isCurrent(last, listed)
          ? { ...fromApi(gh, repo, last), unconfirmed: failureOf(got) }
          : fromFeed(gh, repo, listed),
    };
  }
  if (last) return { ok: true, value: fromApi(gh, repo, last, failureOf(got)) };
  return { ok: false, ...failureOf(got) };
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
  const got = await apiGet(gh, releasesUrl(gh, repo, page));
  return got.ok ? parseApiReleases(got.body) : undefined;
}
