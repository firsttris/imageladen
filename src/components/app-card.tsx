import { Link } from "@tanstack/react-router";
import type { ReactNode } from "react";
import { AppIcon } from "@/components/app-icon";
import { categoryName } from "@/components/category";
import { InstalledBadge } from "@/components/installed-badge";
import { formatNumber } from "@/lib/format";
import { m } from "@/paraglide/messages.js";
import type { CatalogEntry } from "../../shared/catalog.ts";

/** An app on Discover: icon, name, the one sentence that says what it is, its category and its stars; `meta` is a rank or a date */
export function AppCard({ entry, meta }: { entry: CatalogEntry; meta?: ReactNode }) {
  return (
    <Link
      to="/apps/$id"
      params={{ id: entry.id }}
      className="flex h-full items-center gap-4 rounded-2xl border border-border bg-card p-4 text-foreground hover:border-muted-foreground/40 hover:text-foreground"
    >
      <AppIcon id={entry.id} name={entry.name} icon={entry.icon} />
      <div className="flex min-w-0 flex-auto flex-col gap-1">
        <div className="flex items-baseline gap-2">
          <span className="truncate text-[15px] font-semibold">{entry.name}</span>
          {meta && <span className="ml-auto flex-none text-xs text-muted-foreground">{meta}</span>}
        </div>
        <p className="m-0 line-clamp-2 text-[13px] leading-snug text-muted-foreground">{entry.summary}</p>
        <div className="flex flex-wrap items-center gap-2 pt-0.5 text-xs text-muted-foreground">
          <span className="rounded-full border border-border px-2 py-0.5">
            {categoryName[entry.category]()}
          </span>
          <InstalledBadge id={entry.id} />
          <span>{m.stars_count({ count: formatNumber(entry.stars) })}</span>
        </div>
      </div>
    </Link>
  );
}
