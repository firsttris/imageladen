import { Hono } from "hono";
import type { ApiError } from "../../../shared/errors.ts";
import { downloadInfo } from "../../assets/index.ts";
import { ensureCatalog, getEntry } from "../../catalog/index.ts";
import type { Context } from "../../context.ts";
import { fetchReadme, fetchReleases } from "../../github/index.ts";
import { getInstalled } from "../../registry/index.ts";
import { githubError } from "./github-error.ts";

/** README and releases of a catalog app, or of an installed app from a repository outside it (PLAN.md, "Part 3: API") */
export const appRoutes = (ctx: Context) => {
  const entryOf = async (id: string) => {
    await ensureCatalog(ctx.catalog).catch(() => undefined);
    const installed = getInstalled(ctx.db, id);
    return (
      getEntry(ctx.db, id) ??
      (installed?.repo ? { repo: installed.repo, defaultBranch: "HEAD", readmePath: null } : undefined)
    );
  };
  const notFound = { code: "not_found" } satisfies ApiError;

  return new Hono()
    .get("/apps/:id/readme", async (c) => {
      const entry = await entryOf(c.req.param("id"));
      if (!entry) return c.json(notFound, 404);
      const result = await fetchReadme(ctx.github, entry);
      if (result.ok) return c.json(result.value, 200);
      const { body, status } = githubError(result);
      return c.json(body, status);
    })
    .get("/apps/:id/releases", async (c) => {
      const entry = await entryOf(c.req.param("id"));
      if (!entry) return c.json(notFound, 404);
      const result = await fetchReleases(ctx.github, entry.repo);
      if (result.ok) return c.json(await result.value.shown(), 200);
      const { body, status } = githubError(result);
      return c.json(body, status);
    })
    .get("/apps/:id/download", async (c) => {
      const entry = await entryOf(c.req.param("id"));
      if (!entry) return c.json(notFound, 404);
      const result = await fetchReleases(ctx.github, entry.repo);
      if (!result.ok) {
        const { body, status } = githubError(result);
        return c.json(body, status);
      }
      // The feed that stands in for the API lists no files
      if (result.value.source === "feed") return c.json({ code: "rate_limited" } satisfies ApiError, 429);
      const pattern = "assetPattern" in entry ? entry.assetPattern : undefined;
      const info = downloadInfo(result.value.releases, { pattern });
      return info ? c.json(info, 200) : c.json({ code: "no_release" } satisfies ApiError, 404);
    });
};
