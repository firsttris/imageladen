import { describe, expect, it } from "vitest";
import { openDatabase } from "../db/client.ts";
import { createGithubContext } from "./context.ts";
import type { Fetcher } from "./http.ts";
import { fetchReadme } from "./readme.ts";
import { fetchReleases, isJumbled, parseFeed } from "./releases.ts";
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
    const [release] = (await result.value.shown()).releases;
    expect(release?.assets[0]?.digest).toBe("sha256:0123456789abcdef");
    expect(release?.notesHtml).toContain('href="https://github.com/usebruno/bruno/blob/v2.0.0/docs/bug.md"');
    expect(release?.notesHtml).not.toContain("script");
  });

  it("sends the token and the ETag, and uses the cache on 304", async () => {
    const body = JSON.stringify([apiRelease("v2.0.0")]);
    const { fetcher, calls } = fakeFetcher({ [API]: { body, headers: { etag: '"abc"' } } });
    const gh = context(fetcher, { IMAGELADEN_GITHUB_TOKEN: "secret" });
    await fetchReleases(gh, "usebruno/bruno");
    const second = await fetchReleases(gh, "usebruno/bruno", { maxAgeMs: 0 });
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

  it("renders the feed's notes only when they are shown", async () => {
    const { fetcher } = fakeFetcher({ [API]: limited, [FEED]: { body: atomFeed("a/b", ["release/1.0"]) } });
    const result = await fetchReleases(context(fetcher), "usebruno/bruno");
    const [shown] = result.ok ? (await result.value.shown()).releases : [];
    expect(shown?.notesHtml).toContain('/blob/release/1.0/docs/bug.md"');
    expect(shown?.notesHtml).not.toContain("script");
  });

  it("asks once for what is needed several times within five minutes, unless a newer release is known", async () => {
    const { fetcher, calls } = fakeFetcher({ [API]: { body: JSON.stringify([apiRelease("v2.0.0")]) } });
    const gh = context(fetcher);
    await fetchReleases(gh, "usebruno/bruno");
    await fetchReleases(gh, "usebruno/bruno", { tag: "v2.0.0" });
    expect(calls).toHaveLength(1);
    await fetchReleases(gh, "usebruno/bruno", { tag: "v2.1.0" });
    expect(calls).toHaveLength(2);
  });

  it("keeps the files of the last answer when the feed names no newer release", async () => {
    const routes: Record<string, Route> = {
      [API]: { body: JSON.stringify([apiRelease("v2.0.0")]) },
      [FEED]: { body: atomFeed("usebruno/bruno", ["v2.0.0"]) },
    };
    const gh = context(fakeFetcher(routes).fetcher);
    await fetchReleases(gh, "usebruno/bruno");
    routes[API] = limited;
    const ask = () => fetchReleases(gh, "usebruno/bruno", { maxAgeMs: 0 });
    expect(await ask()).toMatchObject({ ok: true, value: { source: "api", releases: [{ tag: "v2.0.0" }] } });
    routes[FEED] = { body: atomFeed("usebruno/bruno", ["v2.1.0", "v2.0.0"]) };
    expect(await ask()).toMatchObject({ ok: true, value: { source: "feed" } });
    routes[FEED] = { status: 500 };
    expect(await ask()).toMatchObject({
      ok: true,
      value: { source: "api", stale: { code: "rate_limited" } },
    });
  });

  it("does not trust the last answer when its newest release had no AppImage yet", async () => {
    const early = { ...apiRelease("v2.0.0"), assets: [] };
    const routes: Record<string, Route> = { [API]: { body: JSON.stringify([early, apiRelease("v1.0.0")]) } };
    const gh = context(fakeFetcher(routes).fetcher);
    await fetchReleases(gh, "usebruno/bruno");
    routes[API] = limited;
    routes[FEED] = { body: atomFeed("usebruno/bruno", ["v2.0.0", "v1.0.0"]) };
    expect(await fetchReleases(gh, "usebruno/bruno", { maxAgeMs: 0 })).toMatchObject({
      value: { source: "feed" },
    });
  });

  it("asks again for an answer dated in the future, as after a corrected clock", async () => {
    const { fetcher, calls } = fakeFetcher({ [API]: { body: JSON.stringify([apiRelease("v2.0.0")]) } });
    const gh = context(fetcher);
    await fetchReleases(gh, "usebruno/bruno");
    const entry = gh.cache.get(calls[0]?.url ?? "");
    if (entry) gh.cache.put(calls[0]?.url ?? "", { ...entry, fetchedAt: Date.now() + 3_600_000 });
    await fetchReleases(gh, "usebruno/bruno");
    expect(calls).toHaveLength(2);
  });

  it("goes on without a token that GitHub refuses, and does not use it again", async () => {
    const withToken = (init?: RequestInit) => new Headers(init?.headers).has("authorization");
    const { fetcher, calls } = fakeFetcher({
      [API]: (init) => (withToken(init) ? { status: 401 } : { body: JSON.stringify([apiRelease("v2.0.0")]) }),
    });
    const gh = context(fetcher, { IMAGELADEN_GITHUB_TOKEN: "expired" });
    expect(await fetchReleases(gh, "usebruno/bruno")).toMatchObject({ ok: true });
    await fetchReleases(gh, "usebruno/bruno", { maxAgeMs: 0 });
    expect(calls.map((call) => "authorization" in call.headers)).toEqual([true, false, false]);
  });

  it("treats a connection that breaks within the answer as unreachable", async () => {
    const broken = new ReadableStream({ start: (controller) => controller.error(new Error("reset")) });
    const gh = context(async () => new Response(broken));
    expect(await fetchReleases(gh, "usebruno/bruno")).toMatchObject({ code: "github_unavailable" });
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

// RPCS3/rpcs3-binaries-linux, 2027-01-01: every release tags the same commit, so the list is sorted by tag name
describe("fetchReleases in a list without an order", () => {
  const LATEST = "https://api.github.com/repos/usebruno/bruno/releases/latest";
  const build = (tag: string, published_at: string) =>
    apiRelease(tag, { created_at: "2018-12-31T15:28:29Z", published_at });
  const body = JSON.stringify([
    build("build-fff0", "2021-09-24T18:37:11Z"),
    build("build-ffeb", "2025-09-19T08:54:45Z"),
    build("build-ffea", "2020-10-08T16:20:36Z"),
  ]);
  const latest = JSON.stringify(build("build-cf7c", "2027-01-01T12:33:55Z"));
  const inOrder = ["build-cf7c", "build-ffeb", "build-fff0", "build-ffea"];
  const tags = (result: Awaited<ReturnType<typeof fetchReleases>>) =>
    result.ok ? result.value.releases.map((release) => release.tag) : result.code;

  it("asks for the latest release and sorts by date, from the cache too", async () => {
    const { fetcher, calls } = fakeFetcher({ [API]: { body }, [LATEST]: { body: latest } });
    const gh = context(fetcher);
    expect(tags(await fetchReleases(gh, "usebruno/bruno"))).toEqual(inOrder);
    expect(tags(await fetchReleases(gh, "usebruno/bruno"))).toEqual(inOrder);
    expect(calls).toHaveLength(2);
  });

  it("goes by date alone when there are only pre-releases, and gives up when GitHub does not answer", async () => {
    const only = context(fakeFetcher({ [API]: { body } }).fetcher);
    expect(tags(await fetchReleases(only, "usebruno/bruno"))).toEqual(inOrder.slice(1));
    const broken = context(fakeFetcher({ [API]: { body }, [LATEST]: { status: 500 } }).fetcher);
    expect(tags(await fetchReleases(broken, "usebruno/bruno"))).toBe("github_unavailable");
  });

  it("tells a jumbled feed from one with an old release edited later", () => {
    const feed = (...dates: string[]) =>
      dates.map((publishedAt) => ({ publishedAt }) as Parameters<typeof isJumbled>[0][number]);
    expect(isJumbled(feed("2021", "2025", "2020", "2022", "2020", "2026"))).toBe(true);
    expect(isJumbled(feed("2026", "2025", "2027", "2023"))).toBe(false);
  });
});

describe("parseFeed", () => {
  it("takes the tag from the link and the notes as text", () => {
    const [release] = parseFeed(atomFeed("a/b", ["release/1.0"]));
    expect(release).toMatchObject({
      tag: "release/1.0",
      notes: "Changes\nFixed a bug",
      publishedAt: "2026-12-01T10:00:00Z",
    });
  });
});
