import { useQuery } from "@tanstack/react-query";
import { installedQuery } from "@/lib/installed";
import { m } from "@/paraglide/messages.js";

/** Marks an app of the catalog that is installed already */
export function InstalledBadge({ id }: { id: string }) {
  const installed = useQuery(installedQuery).data;
  if (!installed?.ok || !installed.data.some((app) => app.id === id)) return null;
  return (
    <span className="flex-none rounded-full border border-success/40 px-2 py-0.5 text-xs text-success">
      {m.installed_title()}
    </span>
  );
}
