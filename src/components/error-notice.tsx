import { Button } from "@/components/ui/button";
import { formatDateTime } from "@/lib/format";
import { m } from "@/paraglide/messages.js";
import type { ApiError } from "../../shared/errors.ts";

/** The text for an error code of the API; only the interface translates them */
export function errorText(error: ApiError): string {
  switch (error.code) {
    case "rate_limited":
      return typeof error.params?.reset === "string"
        ? m.error_rate_limited_until({ time: formatDateTime(error.params.reset) })
        : m.error_rate_limited();
    case "github_unavailable":
      return m.error_github_unavailable();
    case "not_found":
      return m.error_not_found();
    case "catalog_unavailable":
      return m.error_catalog_unavailable();
    case "no_release":
      return m.error_no_release();
    case "version_not_found":
      return m.error_version_not_found();
    case "no_matching_asset":
      return m.error_no_matching_asset();
    case "ambiguous_asset":
      return m.error_ambiguous_asset();
    case "download_interrupted":
      return m.error_download_interrupted();
    case "checksum_mismatch":
      return m.error_checksum_mismatch();
    case "disk_full":
      return m.error_disk_full();
    case "busy":
      return m.error_busy();
    case "not_installed":
      return m.error_not_installed();
    case "cancelled":
      return m.error_cancelled();
    case "pinned":
      return m.error_pinned({ version: String(error.params?.version ?? "") });
    case "version_not_on_disk":
      return m.error_version_not_on_disk();
    case "not_appimage":
      return m.error_not_appimage();
    case "already_installed":
      return m.error_already_installed();
    case "not_scanned":
      return m.error_not_scanned();
    default:
      return m.error_generic();
  }
}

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
