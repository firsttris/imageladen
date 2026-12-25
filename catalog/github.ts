import { z } from "zod";

/**
 * Repository data for the catalog through GitHub's GraphQL API, many repositories per request (PLAN.md, "Scale
 * of the build"). Each repository is an aliased field; a missing or renamed one comes back as null with an
 * error for its alias, which leaves it out without failing the batch.
 */

export type RepoInfo = {
  repo: string;
  name: string;
  description: string | null;
  stars: number;
  license: string | null;
  archived: boolean;
  defaultBranch: string;
  readmePath: string | null;
  topics: string[];
  avatar: string;
  lastRelease: string | null;
  /** When the repository was made (YYYY-MM-DD); missing in cache entries from before it was asked for */
  createdAt?: string;
  hasAppImage: boolean;
  fetchedAt: string;
};

const releaseSchema = z.object({
  publishedAt: z.string().nullable(),
  isDraft: z.boolean(),
  releaseAssets: z.object({ nodes: z.array(z.object({ name: z.string() })) }),
});

const repositorySchema = z.object({
  nameWithOwner: z.string(),
  name: z.string(),
  description: z.string().nullable(),
  stargazerCount: z.number(),
  createdAt: z.string(),
  isArchived: z.boolean(),
  licenseInfo: z.object({ spdxId: z.string().nullable() }).nullable(),
  defaultBranchRef: z.object({ name: z.string() }).nullable(),
  owner: z.object({ avatarUrl: z.string() }),
  repositoryTopics: z.object({ nodes: z.array(z.object({ topic: z.object({ name: z.string() }) })) }),
  object: z
    .object({ entries: z.array(z.object({ name: z.string(), type: z.string() })).optional() })
    .nullable(),
  releases: z.object({ nodes: z.array(releaseSchema) }),
});

const responseSchema = z.object({
  data: z
    .object({
      rateLimit: z
        .object({ cost: z.number(), remaining: z.number(), resetAt: z.string() })
        .nullable()
        .optional(),
    })
    .catchall(z.unknown())
    .nullable()
    .optional(),
  errors: z.array(z.object({ type: z.string().optional(), message: z.string() })).optional(),
});

const REPO_FIELDS = `
  nameWithOwner name description stargazerCount createdAt isArchived
  licenseInfo { spdxId }
  defaultBranchRef { name }
  owner { avatarUrl(size: 128) }
  repositoryTopics(first: 20) { nodes { topic { name } } }
  object(expression: "HEAD:") { ... on Tree { entries { name type } } }
  releases(first: 5, orderBy: { field: CREATED_AT, direction: DESC }) {
    nodes { publishedAt isDraft releaseAssets(first: 50) { nodes { name } } }
  }`;

export function buildQuery(repos: string[]): string {
  const fields = repos.map((repo, i) => {
    const [owner = "", name = ""] = repo.split("/");
    return `r${i}: repository(owner: ${JSON.stringify(owner)}, name: ${JSON.stringify(name)}) {${REPO_FIELDS}\n}`;
  });
  return `query {\n rateLimit { cost remaining resetAt }\n${fields.join("\n")}\n}`;
}

const README = /^readme(\.(md|markdown|mdown|rst|txt|org|adoc|asciidoc))?$/i;
const APPIMAGE = /\.appimage$/i;

/** The README in the root, preferring Markdown when there are several */
export const readmeOf = (entries: { name: string; type: string }[]): string | null => {
  const readmes = entries
    .filter((entry) => entry.type === "blob" && README.test(entry.name))
    .map((e) => e.name);
  return readmes.find((name) => /\.(md|markdown)$/i.test(name)) ?? readmes[0] ?? null;
};

export function toRepoInfo(raw: unknown, fetchedAt: string): RepoInfo | undefined {
  const parsed = repositorySchema.safeParse(raw);
  if (!parsed.success) return undefined;
  const r = parsed.data;
  const releases = r.releases.nodes.filter((release) => !release.isDraft);
  return {
    repo: r.nameWithOwner,
    name: r.name,
    description: r.description,
    stars: r.stargazerCount,
    license: r.licenseInfo?.spdxId && r.licenseInfo.spdxId !== "NOASSERTION" ? r.licenseInfo.spdxId : null,
    archived: r.isArchived,
    defaultBranch: r.defaultBranchRef?.name ?? "main",
    readmePath: readmeOf(r.object?.entries ?? []),
    topics: r.repositoryTopics.nodes.map((node) => node.topic.name),
    avatar: r.owner.avatarUrl,
    lastRelease: releases[0]?.publishedAt?.slice(0, 10) ?? null,
    createdAt: r.createdAt.slice(0, 10),
    hasAppImage: releases.some((release) =>
      release.releaseAssets.nodes.some((asset) => APPIMAGE.test(asset.name)),
    ),
    fetchedAt,
  };
}

export type BatchResult = {
  /** Keyed by the repository as asked for, lower case; null when it does not exist (any more) */
  infos: Map<string, RepoInfo | null>;
  remaining: number | undefined;
};

export type FetchLike = (url: string, init: RequestInit) => Promise<Response>;

/** One GraphQL request for a batch of repositories */
export async function fetchBatch(
  repos: string[],
  token: string,
  fetcher: FetchLike = fetch,
  now = () => new Date().toISOString(),
): Promise<BatchResult> {
  const res = await fetcher("https://api.github.com/graphql", {
    method: "POST",
    headers: {
      authorization: `Bearer ${token}`,
      "content-type": "application/json",
      "user-agent": "imageladen-catalog",
    },
    body: JSON.stringify({ query: buildQuery(repos) }),
  });
  if (!res.ok) throw new Error(`GitHub GraphQL: HTTP ${res.status} ${(await res.text()).slice(0, 200)}`);
  const parsed = responseSchema.safeParse(await res.json().catch(() => null));
  if (!parsed.success) throw new Error("GitHub GraphQL: unexpected answer");
  const body = parsed.data;
  const data = body.data ?? {};
  const fatal = body.errors?.find((error) => error.type !== "NOT_FOUND");
  if (!body.data && fatal) throw new Error(`GitHub GraphQL: ${fatal.message}`);
  const fetchedAt = now();
  // A null alias means "gone" only when every error is NOT_FOUND; after a timeout or an internal error it is
  // unknown and stays out, so the next run asks again instead of dropping the app for a week
  const onlyNotFound = (body.errors?.length ?? 0) > 0 && !fatal;
  const infos = new Map(
    repos.flatMap((repo, i): [string, RepoInfo | null][] => {
      const raw = (data as Record<string, unknown>)[`r${i}`];
      if (raw == null) return onlyNotFound ? [[repo.toLowerCase(), null]] : [];
      const info = toRepoInfo(raw, fetchedAt);
      // It exists, so it is not gone: GitHub left out a part of it, and the next run asks again
      if (!info) console.error(`GitHub GraphQL: incomplete answer for ${repo}`);
      return info ? [[repo.toLowerCase(), info]] : [];
    }),
  );
  return { infos, remaining: data.rateLimit?.remaining };
}
