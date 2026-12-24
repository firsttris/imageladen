import { Link } from "@tanstack/react-router";
import { AppIcon } from "@/components/app-icon";
import { categoryName } from "@/components/category";
import { InstalledBadge } from "@/components/installed-badge";
import { formatNumber, formatRelative } from "@/lib/format";
import { m } from "@/paraglide/messages.js";
import type { CatalogEntry } from "../../shared/catalog.ts";

/** An app in the list view of a category or search: icon, name, category, description, stars and last release */
export function AppRow({ entry }: { entry: CatalogEntry }) {
  const meta = [
    m.stars_count({ count: formatNumber(entry.stars) }),
    ...(entry.lastRelease ? [m.released_ago({ when: formatRelative(entry.lastRelease) })] : []),
  ].join(" · ");
  return (
    <Link
      to="/apps/$id"
      params={{ id: entry.id }}
      className="flex items-center gap-4 rounded-xl px-3 py-3.5 text-foreground hover:bg-card hover:text-foreground"
    >
      <AppIcon id={entry.id} name={entry.name} icon={entry.icon} />
      <div className="flex min-w-0 flex-auto flex-col gap-1">
        <div className="flex min-w-0 items-center gap-2">
          <span className="truncate text-[15px] font-semibold">{entry.name}</span>
          <span className="flex-none rounded-full border border-border px-2 py-0.5 text-xs text-muted-foreground">
            {categoryName[entry.category]()}
          </span>
          <InstalledBadge id={entry.id} />
        </div>
        <div className="truncate text-muted-foreground">{entry.summary}</div>
        <div className="text-xs text-muted-foreground">{meta}</div>
      </div>
    </Link>
  );
}
