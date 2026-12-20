import { Hono } from "hono";
import type { ApiError } from "../../../shared/errors.ts";
import { ensureCatalog, getEntry } from "../../catalog/index.ts";
import type { Context } from "../../context.ts";
import { fetchReadme, fetchReleases, type GithubFailure } from "../../github/index.ts";

/** A failure of the github module as an API error with its status */
export const githubError = (failure: GithubFailure) => {
  switch (failure.code) {
    case "not_found":
      return { body: { code: "not_found" } satisfies ApiError, status: 404 as const };
    case "rate_limited":
      return {
        body: {
          code: "rate_limited",
          ...(failure.reset ? { params: { reset: failure.reset } } : {}),
        } satisfies ApiError,
        status: 429 as const,
      };
    case "github_unavailable":
      return {
        body: { code: "github_unavailable", params: { reason: failure.reason } } satisfies ApiError,
        status: 502 as const,
      };
  }
};

/** README and releases of a catalog app (PLAN.md, "Part 3: API") */
export const appRoutes = (ctx: Context) => {
  const entryOf = async (id: string) => {
    await ensureCatalog(ctx.catalog).catch(() => undefined);
    return getEntry(ctx.db, id);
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
      if (result.ok) return c.json(result.value, 200);
      const { body, status } = githubError(result);
      return c.json(body, status);
    });
};
