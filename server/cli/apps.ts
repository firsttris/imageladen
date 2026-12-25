import { resolveAssets } from "../../shared/catalog.ts";
import { EXIT } from "../../shared/exit-codes.ts";
import { readmeSchema, releasesResultSchema } from "../../shared/github.ts";
import { type AppRef, ensureCatalog, lookupApp } from "../catalog/index.ts";

import type { Context } from "../context.ts";
import { fetchReadme, fetchReleases, type GithubFailure } from "../github/index.ts";
import { htmlToText } from "../github/text.ts";
import { failure, type Outcome, success, usage } from "./output.ts";

export const infoHelp = `usage: laden info <id|owner/repo> [--json]

Shows what the catalog knows about an app: repository, category, stars, license, latest release.

examples:
  laden info bruno
  laden info usebruno/bruno --json`;

export const readmeHelp = `usage: laden readme <id|owner/repo> [--json]

Prints the project's README as text; with --json the sanitized HTML, the gallery images and the README's URL.
Works for repositories outside the catalog too.

examples:
  laden readme bruno
  laden readme usebruno/bruno --json`;

export const releasesHelp = `usage: laden releases <id|owner/repo> [--json]

Lists the releases with their files. When the GitHub rate limit is used up the releases come from the
Atom feed, without files ("source": "feed").

examples:
  laden releases bruno
  laden releases usebruno/bruno --json`;

const githubFailure = (failure_: GithubFailure, repo: string): Outcome => {
  switch (failure_.code) {
    case "not_found":
      return failure("not_found", EXIT.notFound, `repository not found on GitHub: ${repo}`);
    case "rate_limited":
      return failure(
        "rate_limited",
        EXIT.network,
        `GitHub rate limit reached${failure_.reset ? ` until ${failure_.reset}` : ""}; set IMAGELADEN_GITHUB_TOKEN`,
        failure_.reset ? { reset: failure_.reset } : undefined,
      );
    case "github_unavailable":
      return failure("github_unavailable", EXIT.network, `GitHub cannot be reached: ${failure_.reason}`);
  }
};

/** The app behind an id or `owner/repo`, with the catalog loaded first (it may not be there yet) */
async function resolve(ctx: Context, ref: string[]): Promise<AppRef | Outcome> {
  if (ref.length !== 1 || !ref[0]) return usage("needs exactly one app: <id|owner/repo>");
  await ensureCatalog(ctx.catalog).catch(() => undefined);
  return (
    lookupApp(ctx.db, ref[0]) ?? failure("not_found", EXIT.notFound, `no app with id or repository ${ref[0]}`)
  );
}

const isOutcome = (value: AppRef | Outcome): value is Outcome => "ok" in value;

export async function info(ctx: Context, ref: string[]): Promise<Outcome> {
  const app = await resolve(ctx, ref);
  if (isOutcome(app)) return app;
  if (!app.entry) return failure("not_found", EXIT.notFound, `${app.repo} is not in the catalog`);
  const source = (await ensureCatalog(ctx.catalog).catch(() => undefined)) ?? "file:///";
  const entry = resolveAssets(app.entry, source);
  const text = [
    `${entry.name} (${entry.id})`,
    entry.summary,
    `repository: https://github.com/${entry.repo}`,
    `category:   ${entry.category}`,
    `stars:      ${entry.stars}`,
    `license:    ${entry.license ?? "unknown"}`,
    `released:   ${entry.lastRelease ?? "unknown"}`,
    ...(entry.archived ? ["archived:   yes"] : []),
  ].join("\n");
  return success(entry, text);
}

export async function readme(ctx: Context, ref: string[]): Promise<Outcome> {
  const app = await resolve(ctx, ref);
  if (isOutcome(app)) return app;
  const result = await fetchReadme(ctx.github, app);
  if (!result.ok) return githubFailure(result, app.repo);
  const text = htmlToText(result.value.html);
  return success(readmeSchema.parse(result.value), text === "" ? `${app.repo} has no README` : text);
}

const size = (bytes: number | null) => (bytes === null ? "" : ` (${(bytes / 1024 / 1024).toFixed(1)} MB)`);

export async function releases(ctx: Context, ref: string[]): Promise<Outcome> {
  const app = await resolve(ctx, ref);
  if (isOutcome(app)) return app;
  const result = await fetchReleases(ctx.github, app.repo);
  if (!result.ok) return githubFailure(result, app.repo);
  const lines = result.value.releases.flatMap((release) => [
    `${release.tag}${release.prerelease ? " (pre-release)" : ""}  ${release.publishedAt?.slice(0, 10) ?? ""}`,
    ...release.assets.map((asset) => `  ${asset.name}${size(asset.size)}`),
  ]);
  const note =
    result.value.source === "feed" ? ["(from the Atom feed: rate limit reached, files not listed)"] : [];
  return success(
    releasesResultSchema.parse(await result.value.shown()),
    [...note, ...(lines.length > 0 ? lines : [`${app.repo} has no releases`])].join("\n"),
  );
}
