import { Link } from "@tanstack/react-router";
import { AppIcon } from "@/components/app-icon";
import { formatNumber, formatRelative } from "@/lib/format";
import { m } from "@/paraglide/messages.js";
import type { CatalogEntry } from "../../shared/catalog.ts";

/** An app in the list of a category or search: icon, name, description, stars and last release */
export function AppRow({ entry }: { entry: CatalogEntry }) {
  const meta = [
    m.stars_count({ count: formatNumber(entry.stars) }),
    ...(entry.lastRelease ? [m.released_ago({ when: formatRelative(entry.lastRelease) })] : []),
  ].join(" · ");
  return (
    <Link
      to="/apps/$id"
      params={{ id: entry.id }}
      className="flex items-center gap-4 border-b border-border py-4 text-foreground hover:bg-card/50"
    >
      <AppIcon id={entry.id} name={entry.name} icon={entry.icon} />
      <div className="flex min-w-0 flex-auto flex-col gap-1">
        <div className="text-[15px] font-semibold">{entry.name}</div>
        <div className="truncate text-muted-foreground">{entry.summary}</div>
        <div className="text-xs text-muted-foreground">{meta}</div>
      </div>
    </Link>
  );
}
