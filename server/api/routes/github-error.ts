import type { ApiError } from "../../../shared/errors.ts";
import type { GithubFailure } from "../../github/context.ts";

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
