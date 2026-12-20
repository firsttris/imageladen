import type { GithubPreview } from "../../shared/sources.ts";
import { archesOf, hostArch, isAppImage, pickAsset, pickRelease } from "../assets/index.ts";
import { findByRepo } from "../catalog/index.ts";
import type { Context } from "../context.ts";
import { fetchReadme, fetchReleases, fetchRepo } from "../github/index.ts";
import { type Failure, fail, parseAppRef } from "../installer/index.ts";
import { listInstalled } from "../registry/index.ts";

/**
 * "Add from GitHub" (PLAN.md, "Part 3: API", `POST /api/sources/github/preview`): what a repository outside the
 * catalog offers before it is installed. Two API requests, the repository and its releases; the README comes
 * from raw.githubusercontent.com.
 */

const REPO = /^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/;

const fitsHost = (name: string) => {
  const arch = hostArch();
  const arches = archesOf(name);
  return arch !== undefined && (arches.includes(arch) || (arches.length === 0 && arch === "x86_64"));
};

export async function previewGithub(ctx: Context, url: string): Promise<GithubPreview | Failure> {
  const repo = parseAppRef(url);
  if (!REPO.test(repo)) return fail("invalid_input", { url });
  const entry = findByRepo(ctx.db, repo);
  const installed = listInstalled(ctx.db).find((app) => app.repo.toLowerCase() === repo.toLowerCase());
  // A catalog app has its own page; the interface opens it, so no request is needed
  if (entry)
    return {
      repo: entry.repo,
      name: entry.name,
      description: entry.summary,
      stars: entry.stars,
      catalogId: entry.id,
      installedId: installed?.id ?? null,
      release: null,
      assets: [],
      suggested: null,
      hasReadme: true,
    };
  const info = await fetchRepo(ctx.github, repo);
  if (!info.ok && info.code === "not_found") return fail("not_found", { app: repo });
  const releases = await fetchReleases(ctx.github, repo);
  if (!releases.ok)
    return fail(
      releases.code,
      releases.code === "rate_limited" && releases.reset ? { reset: releases.reset } : undefined,
    );
  if (releases.value.source === "feed") return fail("rate_limited");
  const chosen = pickRelease(releases.value.releases);
  const release = chosen && "pick" in chosen ? chosen.release : undefined;
  const pick = release ? pickAsset(release) : undefined;
  const readme = await fetchReadme(ctx.github, {
    repo,
    defaultBranch: info.ok ? info.value.defaultBranch : "HEAD",
    readmePath: null,
  });
  const fullName = info.ok ? info.value.repo : repo;
  return {
    repo: fullName,
    name: fullName.split("/")[1] ?? fullName,
    description: info.ok ? info.value.description : null,
    stars: info.ok ? info.value.stars : null,
    catalogId: null,
    installedId: installed?.id ?? null,
    release: release ? { tag: release.tag, publishedAt: release.publishedAt } : null,
    assets: (release?.assets ?? [])
      .filter((asset) => isAppImage(asset.name))
      .map((asset) => ({
        name: asset.name,
        size: asset.size,
        arches: archesOf(asset.name),
        fits: fitsHost(asset.name),
      })),
    suggested: pick?.ok ? pick.asset.name : null,
    hasReadme: readme.ok && readme.value.html !== "",
  };
}
