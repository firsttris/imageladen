import type { ApiError } from "../../../shared/errors.ts";
import type { Failure } from "../../installer/index.ts";

/** HTTP status for the installer's and updater's error codes */
export const STATUS: Record<string, 400 | 404 | 409 | 429 | 502> = {
  not_found: 404,
  not_installed: 404,
  version_not_found: 404,
  version_not_on_disk: 404,
  no_release: 404,
  no_matching_asset: 404,
  ambiguous_asset: 409,
  busy: 409,
  pinned: 409,
  already_installed: 409,
  duplicate: 409,
  sandbox_unavailable: 409,
  not_appimage: 400,
  incomplete_file: 400,
  invalid_input: 400,
  rate_limited: 429,
  github_unavailable: 502,
};

export const apiError = (failure: Failure) =>
  ({
    code: failure.code,
    ...(failure.params && Object.keys(failure.params).length > 0 ? { params: failure.params } : {}),
    ...(failure.candidates ? { candidates: failure.candidates } : {}),
  }) as ApiError;

export const isFailure = (value: object): value is Failure => "ok" in value && value.ok === false;

/** The hook for `zValidator`: a body that does not fit its schema answers `invalid_input` */
export const invalidBody = (
  result: { success: boolean },
  c: { json: (body: ApiError, status: 400) => Response },
) => {
  if (!result.success) return c.json({ code: "invalid_input" }, 400);
};
