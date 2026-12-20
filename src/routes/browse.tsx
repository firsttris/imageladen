import { useInfiniteQuery } from "@tanstack/react-query";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useWindowVirtualizer } from "@tanstack/react-virtual";
import { useEffect } from "react";
import { z } from "zod";
import { AppRow } from "@/components/app-row";
import { categoryName } from "@/components/category";
import { ErrorNotice } from "@/components/error-notice";
import { SearchBox } from "@/components/search-box";
import { catalogPagesQuery } from "@/lib/api";
import { formatNumber } from "@/lib/format";
import { cn } from "@/lib/utils";
import { m } from "@/paraglide/messages.js";
import { categorySchema, type Sort, sortSchema, sorts } from "../../shared/catalog.ts";

const searchSchema = z.object({
  q: z.string().optional().catch(undefined),
  category: categorySchema.optional().catch(undefined),
  sort: sortSchema.optional().catch(undefined),
});

const sortName: Record<Sort, () => string> = {
  popular: m.sort_popular,
  updated: m.sort_updated,
  name: m.sort_name,
};

function SortButtons({ current }: { current: Sort }) {
  return (
    <nav aria-label={m.sort_label()} className="flex flex-wrap gap-2">
      {sorts.map((sort) => (
        <Link
          key={sort}
          to="/browse"
          search={(previous) => ({ ...previous, sort })}
          aria-current={sort === current ? "true" : undefined}
          className={cn(
            "rounded-full px-4 py-2 text-[13px] font-medium",
            sort === current
              ? "bg-primary text-primary-foreground hover:text-primary-foreground"
              : "bg-card text-foreground",
          )}
        >
          {sortName[sort]()}
        </Link>
      ))}
    </nav>
  );
}

/** The results as a virtual list: only the visible rows are in the page, more are loaded near the end */
function Results({ query }: { query: z.infer<typeof searchSchema> }) {
  const pages = useInfiniteQuery(catalogPagesQuery(query));
  const entries = pages.data?.pages.flatMap((page) => (page.ok ? page.data.entries : [])) ?? [];
  const virtualizer = useWindowVirtualizer({ count: entries.length, estimateSize: () => 89, overscan: 8 });
  const items = virtualizer.getVirtualItems();
  const last = items.at(-1)?.index ?? 0;
  const { hasNextPage, isFetchingNextPage, fetchNextPage } = pages;
  useEffect(() => {
    if (hasNextPage && !isFetchingNextPage && last >= entries.length - 10) fetchNextPage();
  }, [last, entries.length, hasNextPage, isFetchingNextPage, fetchNextPage]);
  const first = pages.data?.pages[0];
  if (first && !first.ok) return <ErrorNotice error={first.error} onRetry={() => pages.refetch()} />;
  if (first?.ok && first.data.total === 0) return <p className="text-muted-foreground">{m.no_results()}</p>;
  return (
    <ul className="relative m-0 list-none p-0" style={{ height: virtualizer.getTotalSize() }}>
      {items.map((item) => {
        const entry = entries[item.index];
        return entry ? (
          <li
            key={entry.id}
            data-index={item.index}
            ref={virtualizer.measureElement}
            className="absolute top-0 left-0 w-full"
            style={{ transform: `translateY(${item.start - virtualizer.options.scrollMargin}px)` }}
          >
            <AppRow entry={entry} />
          </li>
        ) : null;
      })}
    </ul>
  );
}

function Browse() {
  const query = Route.useSearch();
  const sort = query.sort ?? (query.q ? undefined : "popular");
  const pages = useInfiniteQuery(catalogPagesQuery({ ...query, sort }));
  const first = pages.data?.pages[0];
  const total = first?.ok ? formatNumber(first.data.total) : undefined;
  const title = query.category ? categoryName[query.category]() : query.q ? m.search_title() : m.all_apps();
  return (
    <>
      <SearchBox value={query.q} category={query.category} />
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="flex flex-col gap-1">
          <h1 className="m-0 text-[28px] font-semibold">{title}</h1>
          {total !== undefined && (
            <p aria-live="polite" className="m-0 text-muted-foreground">
              {query.q ? m.results_for({ count: total, query: query.q }) : m.results({ count: total })}
            </p>
          )}
        </div>
        <SortButtons current={sort ?? "popular"} />
      </div>
      <Results query={{ ...query, sort }} />
    </>
  );
}

export const Route = createFileRoute("/browse")({ validateSearch: searchSchema, component: Browse });
