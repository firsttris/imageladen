import { describe, expect, it } from "vitest";
import { buildQuery, fetchBatch, readmeOf, toRepoInfo } from "./github.ts";
import { isStale, refreshCache } from "./repo-cache.ts";

const repository = (overrides: Record<string, unknown> = {}) => ({
  nameWithOwner: "usebruno/bruno",
  name: "bruno",
  description: "API client",
  stargazerCount: 40000,
  createdAt: "2019-08-03T12:00:00Z",
  isArchived: false,
  licenseInfo: { spdxId: "MIT" },
  defaultBranchRef: { name: "main" },
  owner: { avatarUrl: "https://avatars.githubusercontent.com/u/1?s=128" },
  repositoryTopics: { nodes: [{ topic: { name: "api-client" } }] },
  object: {
    entries: [
      { name: "readme.md", type: "blob" },
      { name: "src", type: "tree" },
    ],
  },
  releases: {
    nodes: [
      {
        publishedAt: "2026-12-16T10:00:00Z",
        isDraft: false,
        releaseAssets: { nodes: [{ name: "bruno_x86_64_linux.AppImage" }] },
      },
    ],
  },
  ...overrides,
});

const response = (data: unknown, errors?: unknown) =>
  new Response(JSON.stringify({ data, errors }), { headers: { "content-type": "application/json" } });

describe("buildQuery", () => {
  it("asks for each repository under an alias, safely quoted", () => {
    const query = buildQuery(["a/b", 'c/d"']);
    expect(query).toContain('r0: repository(owner: "a", name: "b")');
    expect(query).toContain('r1: repository(owner: "c", name: "d\\"")');
  });
});

describe("toRepoInfo", () => {
  it("reads the fields the catalog needs", () => {
    expect(toRepoInfo(repository(), "2026-12-20T00:00:00Z")).toEqual({
      repo: "usebruno/bruno",
      name: "bruno",
      description: "API client",
      stars: 40000,
      license: "MIT",
      archived: false,
      defaultBranch: "main",
      readmePath: "readme.md",
      topics: ["api-client"],
      avatar: "https://avatars.githubusercontent.com/u/1?s=128",
      lastRelease: "2026-12-16",
      createdAt: "2019-08-03",
      hasAppImage: true,
      fetchedAt: "2026-12-20T00:00:00Z",
    });
  });

  it("sees no AppImage when no recent release has one", () => {
    const info = toRepoInfo(
      repository({
        releases: {
          nodes: [{ publishedAt: null, isDraft: false, releaseAssets: { nodes: [{ name: "a.deb" }] } }],
        },
      }),
      "x",
    );
    expect(info?.hasAppImage).toBe(false);
  });

  it("treats NOASSERTION as no license", () => {
    expect(toRepoInfo(repository({ licenseInfo: { spdxId: "NOASSERTION" } }), "x")?.license).toBeNull();
  });
});

describe("readmeOf", () => {
  it("prefers Markdown", () => {
    expect(
      readmeOf([
        { name: "README", type: "blob" },
        { name: "README.md", type: "blob" },
      ]),
    ).toBe("README.md");
    expect(readmeOf([{ name: "README.rst", type: "blob" }])).toBe("README.rst");
    expect(readmeOf([{ name: "docs", type: "tree" }])).toBeNull();
  });
});

describe("fetchBatch", () => {
  it("keeps the batch when one repository is gone", async () => {
    const fetcher = async () =>
      response({ rateLimit: { cost: 1, remaining: 900, resetAt: "x" }, r0: repository(), r1: null }, [
        { type: "NOT_FOUND", message: "Could not resolve to a Repository" },
      ]);
    const result = await fetchBatch(["usebruno/bruno", "gone/away"], "t", fetcher);
    expect(result.infos.get("usebruno/bruno")?.stars).toBe(40000);
    expect(result.infos.get("gone/away")).toBeNull();
    expect(result.remaining).toBe(900);
  });

  it("does not take a repository that failed with another error (a timeout) for a missing one", async () => {
    const fetcher = async () =>
      response({ rateLimit: { cost: 1, remaining: 900, resetAt: "x" }, r0: repository(), r1: null }, [
        { message: "Something went wrong while executing your query. This may be the result of a timeout" },
      ]);
    const result = await fetchBatch(["usebruno/bruno", "slow/one"], "t", fetcher);
    expect(result.infos.get("usebruno/bruno")?.stars).toBe(40000);
    expect(result.infos.has("slow/one")).toBe(false);
  });

  it("does not take an incomplete answer for a missing repository", async () => {
    const answered = {
      rateLimit: { cost: 1, remaining: 900, resetAt: "x" },
      r0: { nameWithOwner: "half/one" },
    };
    const result = await fetchBatch(["half/one"], "t", async () => response(answered, []));
    expect(result.infos.has("half/one")).toBe(false);
  });

  it("fails on an HTTP error", async () => {
    const fetcher = async () => new Response("bad credentials", { status: 401 });
    await expect(fetchBatch(["a/b"], "t", fetcher)).rejects.toThrow("HTTP 401");
  });
});

describe("refreshCache", () => {
  const now = () => new Date("2026-12-20T00:00:00Z");

  it("fetches only stale repositories and stops when the points run low", async () => {
    const asked: string[][] = [];
    const fetcher = async (_url: string, init: RequestInit) => {
      const repos = [...String(init.body).matchAll(/owner: \\"([^\\]+)\\", name: \\"([^\\]+)\\"/g)].map(
        (m) => `${m[1]}/${m[2]}`,
      );
      asked.push(repos);
      const data = Object.fromEntries(repos.map((repo, i) => [`r${i}`, repository({ nameWithOwner: repo })]));
      return response({ ...data, rateLimit: { cost: 1, remaining: 10, resetAt: "x" } });
    };
    const cache = { "fresh/one": { info: null, fetchedAt: "2026-12-19T00:00:00Z" } };
    const { cache: next, fetched } = await refreshCache(cache, ["fresh/one", "a/b", "c/d", "e/f"], {
      token: "t",
      batchSize: 2,
      concurrency: 1,
      reserve: 50,
      fetcher,
      now,
    });
    expect(asked).toEqual([["a/b", "c/d"]]);
    expect(fetched).toBe(2);
    expect(next["a/b"]?.info?.repo).toBe("a/b");
    expect(isStale(next, "e/f", now())).toBe(true);
    expect(isStale(next, "fresh/one", now())).toBe(false);
  });

  it("fetches again a fresh repository whose data lacks the creation date", () => {
    const info = toRepoInfo(repository(), "2026-12-19T00:00:00Z");
    const { createdAt: _, ...older } = info ?? ({} as never);
    expect(isStale({ "a/b": { info: older, fetchedAt: "2026-12-19T00:00:00Z" } }, "a/b", now())).toBe(true);
    expect(isStale({ "a/b": { info: info ?? null, fetchedAt: "2026-12-19T00:00:00Z" } }, "a/b", now())).toBe(
      false,
    );
  });
});

describe("refreshCache when GitHub stumbles", () => {
  const now = () => new Date("2026-12-20T00:00:00Z");
  const reposIn = (init: RequestInit) =>
    [...String(init.body).matchAll(/owner: \\"([^\\]+)\\", name: \\"([^\\]+)\\"/g)].map(
      (m) => `${m[1]}/${m[2]}`,
    );
  const answer = (repos: string[]) =>
    response(Object.fromEntries(repos.map((repo, i) => [`r${i}`, repository({ nameWithOwner: repo })])));

  it("tries a batch again after a null answer", async () => {
    const calls = { count: 0 };
    const fetcher = async (_url: string, init: RequestInit) => {
      calls.count += 1;
      return calls.count === 1 ? new Response("null") : answer(reposIn(init));
    };
    const { fetched } = await refreshCache({}, ["a/b", "c/d"], {
      token: "t",
      fetcher,
      now,
      sleep: async () => {},
    });
    expect(fetched).toBe(2);
    expect(calls.count).toBe(2);
  });

  it("splits a failing batch and skips the one repository that keeps failing", async () => {
    const lines: string[] = [];
    const fetcher = async (_url: string, init: RequestInit) => {
      const repos = reposIn(init);
      return repos.includes("bad/one") ? new Response("bad gateway", { status: 502 }) : answer(repos);
    };
    const { cache, fetched } = await refreshCache({}, ["a/b", "bad/one", "c/d", "e/f"], {
      token: "t",
      fetcher,
      now,
      sleep: async () => {},
      log: (line) => lines.push(line),
    });
    expect(fetched).toBe(3);
    expect(cache["bad/one"]).toBeUndefined();
    expect(lines.some((line) => line.includes("skipping bad/one"))).toBe(true);
  });

  it("stops starting batches when the time budget is used up", async () => {
    const fetcher = async (_url: string, init: RequestInit) => answer(reposIn(init));
    const { fetched } = await refreshCache({}, ["a/b", "c/d"], { token: "t", fetcher, now, budgetMs: -1 });
    expect(fetched).toBe(0);
  });
});
