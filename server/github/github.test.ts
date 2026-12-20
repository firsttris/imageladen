import { describe, expect, it } from "vitest";
import { openDatabase } from "../db/client.ts";
import { createGithubContext } from "./context.ts";
import type { Fetcher } from "./http.ts";
import { fetchReadme } from "./readme.ts";
import { fetchReleases, parseFeed } from "./releases.ts";
import { apiRelease, atomFeed, fakeFetcher, type Route } from "./testing.ts";

const RAW = "https://raw.githubusercontent.com";
const API = "https://api.github.com/repos/usebruno/bruno/releases?per_page=20";
const FEED = "https://github.com/usebruno/bruno/releases.atom";
const source = { repo: "usebruno/bruno", defaultBranch: "main", readmePath: "readme.md" };
const limited: Route = {
  status: 403,
  headers: { "x-ratelimit-remaining": "0", "x-ratelimit-reset": "1798000000" },
};

const context = (fetcher: Fetcher, env: Record<string, string> = {}) =>
  createGithubContext(openDatabase(":memory:"), env, fetcher);

describe("fetchReadme", () => {
  it("renders the README from raw.githubusercontent.com and links to it on GitHub", async () => {
    const { fetcher } = fakeFetcher({
      [`${RAW}/usebruno/bruno/main/readme.md`]: { body: "# Bruno\n\n![Shot](shot.png)" },
    });
    const result = await fetchReadme(context(fetcher), source);
    expect(result).toMatchObject({
      ok: true,
      value: {
        url: "https://github.com/usebruno/bruno/blob/main/readme.md",
        images: [{ src: `${RAW}/usebruno/bruno/main/shot.png`, alt: "Shot" }],
      },
    });
  });

  it("is empty when the repository has no README", async () => {
    const { fetcher } = fakeFetcher({});
    const result = await fetchReadme(context(fetcher), { ...source, readmePath: null });
    expect(result).toEqual({
      ok: true,
      value: { html: "", images: [], url: "https://github.com/usebruno/bruno" },
    });
  });

  it("encodes the path and falls back to the last copy when GitHub is down", async () => {
    let up = true;
    const fetcher: Fetcher = async (url) => {
      if (!up) throw new Error("offline");
      expect(url).toBe(`${RAW}/usebruno/bruno/main/docs/READ%20ME.md`);
      return new Response("cached text");
    };
    const gh = context(fetcher);
    await fetchReadme(gh, { ...source, readmePath: "docs/READ ME.md" });
    up = false;
    const result = await fetchReadme(gh, { ...source, readmePath: "docs/READ ME.md" });
    expect(result).toMatchObject({ ok: true, value: { html: "<p>cached text</p>\n" } });
    expect(await fetchReadme(gh, source)).toEqual({
      ok: false,
      code: "github_unavailable",
      reason: "offline",
    });
  });
});

describe("fetchReleases", () => {
  it("reads releases from the API, leaves out drafts and keeps the digest", async () => {
    const body = JSON.stringify([apiRelease("v2.0.0"), apiRelease("v2.1.0-beta", { draft: true })]);
    const { fetcher } = fakeFetcher({ [API]: { body } });
    const result = await fetchReleases(context(fetcher), "usebruno/bruno");
    if (!result.ok) throw new Error(result.code);
    expect(result.value.source).toBe("api");
    expect(result.value.releases).toHaveLength(1);
    const [release] = result.value.releases;
    expect(release?.assets[0]?.digest).toBe("sha256:0123456789abcdef");
    expect(release?.notesHtml).toContain('href="https://github.com/usebruno/bruno/blob/v2.0.0/docs/bug.md"');
    expect(release?.notesHtml).not.toContain("script");
  });

  it("sends the token and the ETag, and uses the cache on 304", async () => {
    const body = JSON.stringify([apiRelease("v2.0.0")]);
    const { fetcher, calls } = fakeFetcher({ [API]: { body, headers: { etag: '"abc"' } } });
    const gh = context(fetcher, { IMAGELADEN_GITHUB_TOKEN: "secret" });
    await fetchReleases(gh, "usebruno/bruno");
    const second = await fetchReleases(gh, "usebruno/bruno");
    expect(second).toMatchObject({ ok: true, value: { releases: [{ tag: "v2.0.0" }] } });
    expect(calls[1]?.headers).toMatchObject({ authorization: "Bearer secret", "if-none-match": '"abc"' });
  });

  it("falls back to the Atom feed when the rate limit is used up", async () => {
    const { fetcher } = fakeFetcher({
      [API]: limited,
      [FEED]: { body: atomFeed("usebruno/bruno", ["v2.0.0", "v1.9.0"]) },
    });
    const result = await fetchReleases(context(fetcher), "usebruno/bruno");
    expect(result).toMatchObject({
      ok: true,
      value: {
        source: "feed",
        releases: [{ tag: "v2.0.0", name: "v2.0.0 & more", assets: [] }, { tag: "v1.9.0" }],
      },
    });
  });

  it("reports the rate limit with its reset when neither feed nor cache help", async () => {
    const { fetcher } = fakeFetcher({ [API]: limited, [FEED]: { status: 500 } });
    expect(await fetchReleases(context(fetcher), "usebruno/bruno")).toEqual({
      ok: false,
      code: "rate_limited",
      reset: new Date(1798000000 * 1000).toISOString(),
    });
  });

  it("is not found for a repository GitHub does not know", async () => {
    const { fetcher } = fakeFetcher({});
    expect(await fetchReleases(context(fetcher), "nobody/nothing")).toEqual({ ok: false, code: "not_found" });
  });
});

describe("parseFeed", () => {
  it("takes the tag from the link and the notes as text and sanitized HTML", () => {
    const [release] = parseFeed(context(fakeFetcher({}).fetcher), "a/b", atomFeed("a/b", ["release/1.0"]));
    expect(release).toMatchObject({
      tag: "release/1.0",
      notes: "Changes\nFixed a bug",
      publishedAt: "2026-12-01T10:00:00Z",
    });
    expect(release?.notesHtml).toContain('href="https://github.com/a/b/blob/release/1.0/docs/bug.md"');
  });
});
