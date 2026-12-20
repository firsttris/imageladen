import type { Fetcher } from "./http.ts";

/** A release as GitHub's REST API returns it, trimmed to what the tests need */
export const apiRelease = (tag: string, overrides: Record<string, unknown> = {}) => ({
  tag_name: tag,
  name: `Release ${tag}`,
  published_at: "2026-12-01T10:00:00Z",
  prerelease: false,
  draft: false,
  body: `## Changes\n\n- Fixed [a bug](docs/bug.md)\n\n<script>alert(1)</script>`,
  html_url: `https://github.com/usebruno/bruno/releases/tag/${tag}`,
  assets: [
    {
      name: `bruno_${tag.replace(/^v/, "")}_x86_64_linux.AppImage`,
      size: 123456789,
      browser_download_url: `https://github.com/usebruno/bruno/releases/download/${tag}/bruno_x86_64_linux.AppImage`,
      digest: "sha256:0123456789abcdef",
    },
  ],
  ...overrides,
});

/** A releases.atom feed as github.com serves it */
export const atomFeed = (repo: string, tags: string[]) => `<?xml version="1.0" encoding="UTF-8"?>
<feed xmlns="http://www.w3.org/2005/Atom" xml:lang="en-US">
  <id>tag:github.com,2008:https://github.com/${repo}/releases</id>
  <title>Release notes from ${repo.split("/")[1]}</title>
  ${tags
    .map(
      (tag) => `<entry>
    <id>tag:github.com,2008:Repository/1/${tag}</id>
    <updated>2026-12-01T10:00:00Z</updated>
    <link rel="alternate" type="text/html" href="https://github.com/${repo}/releases/tag/${tag}"/>
    <title>${tag} &amp; more</title>
    <content type="html">&lt;h2&gt;Changes&lt;/h2&gt;&lt;p&gt;Fixed &lt;a href=&quot;docs/bug.md&quot;&gt;a bug&lt;/a&gt;&lt;/p&gt;</content>
    <author><name>someone</name></author>
  </entry>`,
    )
    .join("\n  ")}
</feed>`;

export type Route = { status?: number; body?: string; headers?: Record<string, string> };

/**
 * A fake GitHub for tests: answers by URL from a table, 404 for anything else. An `etag` header makes it answer a
 * matching If-None-Match with 304, like GitHub does. `calls` records what was asked.
 */
export function fakeFetcher(routes: Record<string, Route | ((init?: RequestInit) => Route)>) {
  const calls: { url: string; headers: Record<string, string> }[] = [];
  const fetcher: Fetcher = async (url, init) => {
    const headers = (init?.headers ?? {}) as Record<string, string>;
    calls.push({ url, headers });
    const entry = routes[url];
    const route = typeof entry === "function" ? entry(init) : entry;
    if (!route) return new Response("Not Found", { status: 404 });
    const etag = route.headers?.etag;
    if (etag && headers["if-none-match"] === etag)
      return new Response(null, { status: 304, headers: route.headers });
    return new Response(route.body ?? "", { status: route.status ?? 200, headers: route.headers });
  };
  return { fetcher, calls };
}
