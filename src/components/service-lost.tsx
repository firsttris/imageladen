import { useServiceLost } from "@/components/progress-provider";
import { m } from "@/paraglide/messages.js";

/** At the top of the page while the service does not answer: nothing here works until it does */
export function ServiceLost() {
  if (!useServiceLost()) return null;
  return (
    <div role="alert" className="rounded-xl border border-warning/50 bg-card px-5 py-4">
      {m.error_service_unreachable()}
    </div>
  );
}
