import { useInfiniteQuery } from "@tanstack/react-query";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useWindowVirtualizer, type VirtualItem } from "@tanstack/react-virtual";
import { useEffect, useRef, useState } from "react";
import { z } from "zod";
import { AppCard } from "@/components/app-card";
import { AppRow } from "@/components/app-row";
import { categoryName } from "@/components/category";
import { ErrorNotice } from "@/components/error-notice";
import { EstablishedToggle, useEstablished } from "@/components/established-toggle";
import { Button } from "@/components/ui/button";
import { useWidth } from "@/components/use-width";
import { useView, ViewToggle } from "@/components/view-toggle";
import { catalogPagesQuery } from "@/lib/api";
import { columnsFor, rowsOf, type View } from "@/lib/layout";
import { usePageTitle } from "@/lib/page-title";
import { cn } from "@/lib/utils";
import { m } from "@/paraglide/messages.js";
import { categorySchema, type Sort, sortSchema, sorts } from "../../shared/catalog.ts";

const searchSchema = z.object({
  q: z.string().optional().catch(undefined),
  category: categorySchema.optional().catch(undefined),
  sort: sortSchema.optional().catch(undefined),
});

const sortName: Record<Sort, () => string> = {
  trending: m.sort_trending,
  popular: m.sort_popular,
  new: m.sort_new,
  updated: m.sort_updated,
  name: m.sort_name,
};

/** A search is ordered by relevance until another sort is chosen; without a text there is no relevance */
function SortButtons({ current, searching }: { current: Sort | undefined; searching: boolean }) {
  const shown: (Sort | undefined)[] = searching ? [undefined, ...sorts] : [...sorts];
  return (
    <nav aria-label={m.sort_label()} className="flex flex-wrap gap-2">
      {shown.map((sort) => (
        <Link
          key={sort ?? "relevance"}
          to="/browse"
          search={(previous) => ({ ...previous, sort })}
          // Exact: the link without a sort would otherwise count as the current page beside the chosen one
          activeOptions={{ exact: true }}
          aria-current={sort === current ? "true" : undefined}
          className={cn(
            "rounded-full px-4 py-2 text-[13px] font-medium",
            sort === current
              ? "bg-primary text-primary-foreground hover:text-primary-foreground"
              : "bg-card text-foreground",
          )}
        >
          {sort ? sortName[sort]() : m.sort_relevance()}
        </Link>
      ))}
    </nav>
  );
}

/**
 * The width and the measured rows of each list when it was left, so Back finds the rows where the restored scroll
 * position expects them: rows only estimated would sit higher or lower than they did, and other apps would show
 */
const leftLists = new Map<string, { width: number; rows: VirtualItem[] }>();

type ResultsProps = {
  query: z.infer<typeof searchSchema> & { established?: boolean };
  view: View;
  onShowAll: () => void;
  onAllCategories: () => void;
};

/**
 * The results as a virtual list of rows: cards side by side in the grid, one app per row in the list. Only the
 * visible rows are in the page; more are loaded near the end.
 */
function Results({ query, view, onShowAll, onAllCategories }: ResultsProps) {
  const pages = useInfiniteQuery(catalogPagesQuery(query));
  const entries = pages.data?.pages.flatMap((page) => (page.ok ? page.data.entries : [])) ?? [];
  const [list, setList] = useState<HTMLUListElement | null>(null);
  const key = JSON.stringify([query, view]);
  const [left] = useState(() => leftLists.get(key));
  const width = useWidth(list, left?.width);
  const columns = view === "grid" ? columnsFor(width) : 1;
  const rows = rowsOf(entries, columns);
  const virtualizer = useWindowVirtualizer({
    count: rows.length,
    estimateSize: () => (view === "grid" ? 132 : 89),
    overscan: 6,
    scrollMargin: list?.offsetTop ?? 0,
    initialMeasurementsCache: left?.rows,
  });
  const widthNow = useRef(width);
  widthNow.current = width;
  useEffect(
    () => () => {
      leftLists.set(key, { width: widthNow.current, rows: virtualizer.takeSnapshot() });
    },
    [key, virtualizer],
  );
  const items = virtualizer.getVirtualItems();
  const last = items.at(-1)?.index ?? 0;
  const { hasNextPage, isFetchingNextPage, isPlaceholderData, fetchNextPage } = pages;
  useEffect(() => {
    if (hasNextPage && !isPlaceholderData && !isFetchingNextPage && last >= rows.length - 4) fetchNextPage();
  }, [last, rows.length, hasNextPage, isPlaceholderData, isFetchingNextPage, fetchNextPage]);
  const first = pages.data?.pages[0];
  if (first && !first.ok) return <ErrorNotice error={first.error} onRetry={() => pages.refetch()} />;
  if (first?.ok && first.data.total === 0)
    return (
      <div className="flex flex-col items-start gap-3">
        <p className="m-0 text-muted-foreground">{m.no_results()}</p>
        {query.q && query.category && (
          <Button variant="outline" onClick={onAllCategories}>
            {m.search_all_categories()}
          </Button>
        )}
        {query.established && (
          <Button variant="outline" onClick={onShowAll}>
            {m.show_all_projects()}
          </Button>
        )}
      </div>
    );
  return (
    <ul ref={setList} className="relative m-0 list-none p-0" style={{ height: virtualizer.getTotalSize() }}>
      {items.map((item) => {
        const row = rows[item.index] ?? [];
        return (
          <li
            key={`${view}-${columns}-${item.index}`}
            data-index={item.index}
            ref={virtualizer.measureElement}
            className="absolute top-0 left-0 w-full"
            style={{ transform: `translateY(${item.start - virtualizer.options.scrollMargin}px)` }}
          >
            {view === "grid" ? (
              <ul
                className="m-0 grid list-none gap-3 p-0 pb-3"
                style={{ gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))` }}
              >
                {row.map((entry) => (
                  <li key={entry.id}>
                    <AppCard entry={entry} />
                  </li>
                ))}
              </ul>
            ) : (
              row[0] && <AppRow entry={row[0]} />
            )}
          </li>
        );
      })}
    </ul>
  );
}

/** Keeps the line's height while the shown apps are still those of the search before */
const NBSP = "\u00a0";

function Browse() {
  const query = Route.useSearch();
  const navigate = Route.useNavigate();
  const [view, setView] = useView();
  const sort = query.sort ?? (query.q ? undefined : "popular");
  const [established, setEstablished] = useEstablished();
  const shown = { ...query, sort, ...(established ? { established } : {}) };
  const pages = useInfiniteQuery(catalogPagesQuery(shown));
  const first = pages.data?.pages[0];
  const total = first?.ok ? first.data.total : undefined;
  // A mistyped text is searched as what it means; the line below the title says so
  const corrected = first?.ok ? first.data.corrected : undefined;
  const searched = corrected ?? query.q;
  const resultText = [
    searched ? m.results_for({ count: total ?? 0, query: searched }) : m.results({ count: total ?? 0 }),
    ...(corrected ? [m.results_instead_of({ query: query.q ?? "" })] : []),
  ].join(" ");
  const title = query.category ? categoryName[query.category]() : query.q ? m.search_title() : m.all_apps();
  usePageTitle(query.q && query.category ? `${query.q} · ${title}` : (query.q ?? title));
  return (
    <>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="flex flex-col gap-1">
          <h1 className="m-0 text-[28px] font-semibold">{title}</h1>
          {total !== undefined && (
            <p aria-live="polite" className="m-0 text-muted-foreground">
              {pages.isPlaceholderData ? NBSP : resultText}
            </p>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <SortButtons current={sort} searching={!!query.q} />
          <EstablishedToggle active={established} onChange={setEstablished} />
          <ViewToggle view={view} onChange={setView} />
        </div>
      </div>
      <Results
        query={shown}
        view={view}
        onShowAll={() => setEstablished(false)}
        onAllCategories={() => navigate({ search: (previous) => ({ ...previous, category: undefined }) })}
      />
    </>
  );
}

export const Route = createFileRoute("/browse")({ validateSearch: searchSchema, component: Browse });
