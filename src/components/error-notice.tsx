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
