import { Button } from "@/components/ui/button";
import { formatDateTime } from "@/lib/format";
import { m } from "@/paraglide/messages.js";
import type { ApiError, ErrorCode } from "../../shared/errors.ts";

type Params = ApiError["params"];

/**
 * The text for each error code of the API; only the interface translates them. A `Record` over every code, so
 * a new code does not compile until it has a text. The codes in `genericErrors` say nothing a user can act on.
 */
const TEXT: Record<ErrorCode, (params: Params) => string> = {
  unauthorized: m.error_unauthorized,
  forbidden_origin: m.error_generic,
  invalid_input: m.error_generic,
  internal: m.error_generic,
  timer_failed: m.error_timer_failed,
  token_refused: m.error_token_refused,
  self_not_set_up: m.error_self_not_set_up,
  handler_failed: (params) => m.error_handler_failed({ output: String(params?.output ?? "") }),
  rate_limited: (params) =>
    typeof params?.reset === "string"
      ? m.error_rate_limited_until({ time: formatDateTime(params.reset) })
      : m.error_rate_limited(),
  github_unavailable: m.error_github_unavailable,
  not_found: m.error_not_found,
  catalog_unavailable: m.error_catalog_unavailable,
  no_release: m.error_no_release,
  version_not_found: m.error_version_not_found,
  no_matching_asset: m.error_no_matching_asset,
  ambiguous_asset: m.error_ambiguous_asset,
  download_interrupted: m.error_download_interrupted,
  checksum_mismatch: m.error_checksum_mismatch,
  disk_full: m.error_disk_full,
  busy: m.error_busy,
  not_installed: m.error_not_installed,
  cancelled: m.error_cancelled,
  pinned: (params) => m.error_pinned({ version: String(params?.version ?? "") }),
  version_not_on_disk: m.error_version_not_on_disk,
  not_appimage: m.error_not_appimage,
  incomplete_file: m.error_incomplete_file,
  already_installed: m.error_already_installed,
  duplicate: (params) =>
    m.error_duplicate({
      name: String(params?.name ?? params?.app ?? ""),
      version: String(params?.version ?? ""),
    }),
  not_scanned: m.error_not_scanned,
  fuse_missing: m.error_fuse_missing,
  open_failed: m.error_open_failed,
  sandbox_unavailable: m.error_sandbox_unavailable,
  service_unreachable: m.error_service_unreachable,
  not_in_demo: m.error_not_in_demo,
  folder_unavailable: (params) => m.error_folder_unavailable({ folder: String(params?.folder ?? "") }),
};

/** A code the interface does not know (a newer service) still gets a text */
export const errorText = (error: ApiError): string =>
  (Object.hasOwn(TEXT, error.code) ? TEXT[error.code] : m.error_generic)(error.params);

export function ErrorNotice({ error, onRetry }: { error: ApiError; onRetry?: () => void }) {
  return (
    <div
      role="alert"
      className="flex flex-wrap items-center gap-3 rounded-xl border border-border bg-card px-5 py-4"
    >
      <p className="m-0 flex-[1_1_240px]">{errorText(error)}</p>
      {onRetry && (
        <Button variant="outline" size="sm" onClick={onRetry}>
          {m.retry()}
        </Button>
      )}
    </div>
  );
}
