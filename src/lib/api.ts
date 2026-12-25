import { infiniteQueryOptions, queryOptions } from "@tanstack/react-query";
import { hc } from "hono/client";
import type { ApiType } from "../../server/api/app.ts";
import type { CatalogEntry, SearchQuery, SearchResult } from "../../shared/catalog.ts";
import { type ApiError, apiErrorSchema } from "../../shared/errors.ts";
import type { DownloadInfo, Readme, ReleasesResult } from "../../shared/github.ts";
import { redeemCode, takeToken } from "./token.ts";

const session = { token: "" };

/** Takes the token from the start URL; runs before the first request and before the router reads the address */
export async function signIn(): Promise<void> {
  session.token = await takeToken(window.location, window.history, window.sessionStorage, redeemCode);
}

/** The typed Hono client; every request carries the token of this start */
export const api = hc<ApiType>("/api", { headers: () => ({ authorization: `Bearer ${session.token}` }) });

/** An answer of the API: its data, or the error code it sent (errors are values, PLAN.md "Localization") */
export type Answer<T> = { ok: true; data: T } | { ok: false; error: ApiError };

export async function answer<T>(
  response: Promise<{ ok: boolean; json(): Promise<unknown> }>,
): Promise<Answer<T>> {
  // Rejected: no connection, so the service has ended
  const res = await response.catch(() => undefined);
  if (!res) return { ok: false, error: { code: "service_unreachable" } };
  if (res.ok) return { ok: true, data: (await res.json()) as T };
  const parsed = apiErrorSchema.safeParse(await res.json().catch(() => undefined));
  return { ok: false, error: parsed.success ? parsed.data : { code: "internal" } };
}

const MINUTE = 60 * 1000;

/** An answer stays fresh for a while; an error is asked for again by the next page that needs it */
export const freshFor = (ms: number) => (query: { state: { data?: Answer<unknown> } }) =>
  query.state.data?.ok ? ms : 0;

/** The service refreshes the catalog once a day */
const CATALOG_FRESH = 60 * MINUTE;

export const versionQuery = queryOptions({
  queryKey: ["version"],
  queryFn: async () => (await api.version.$get()).json(),
  staleTime: Number.POSITIVE_INFINITY,
});

export type Featured = {
  /** Chosen by the service each week (server/catalog/week.ts) */
  appOfTheWeek?: { id: string };
  collections: { id: string; title: Record<string, string>; text: Record<string, string>; apps: string[] }[];
  apps: CatalogEntry[];
};

export const featuredQuery = queryOptions({
  queryKey: ["featured"],
  queryFn: () => answer<Featured>(api.featured.$get()),
  staleTime: freshFor(CATALOG_FRESH),
});

export const categoriesQuery = queryOptions({
  queryKey: ["categories"],
  queryFn: () => answer<Record<string, number>>(api.categories.$get()),
  staleTime: freshFor(CATALOG_FRESH),
});

export const catalogQuery = (query: SearchQuery) =>
  queryOptions({
    queryKey: ["catalog", query],
    queryFn: () => answer<SearchResult>(api.catalog.$get({ query: stringify(query) })),
    staleTime: freshFor(CATALOG_FRESH),
    // Not an error: it was the answer to another question
    placeholderData: (previous) => (previous?.ok ? previous : undefined),
  });

/** Every answer that comes from the catalog */
export const CATALOG_KEYS = [["catalog"], ["catalog-pages"], ["featured"], ["categories"], ["app"]];

const PAGE = 50;

const stringify = (query: SearchQuery) =>
  Object.fromEntries(
    Object.entries(query).flatMap(([key, value]) =>
      value === undefined || value === "" ? [] : [[key, String(value)]],
    ),
  );

/** The catalog page by page, for the virtual list of the category and search screen */
export const catalogPagesQuery = (query: Omit<SearchQuery, "limit" | "offset">) =>
  infiniteQueryOptions({
    queryKey: ["catalog-pages", query],
    initialPageParam: 0,
    queryFn: ({ pageParam }) =>
      answer<SearchResult>(
        api.catalog.$get({ query: stringify({ ...query, limit: PAGE, offset: pageParam }) }),
      ),
    staleTime: (query) => (query.state.data?.pages.every((page) => page.ok) ? CATALOG_FRESH : 0),
    // The apps shown stay until the next search has its answer, instead of an empty page in between; an error does not
    placeholderData: (previous) => (previous?.pages.every((page) => page.ok) ? previous : undefined),
    getNextPageParam: (last, pages) => {
      if (!last.ok) return undefined;
      const loaded = pages.reduce((sum, page) => sum + (page.ok ? page.data.entries.length : 0), 0);
      return loaded < last.data.total && last.data.entries.length > 0 ? loaded : undefined;
    },
  });

export const appQuery = (id: string) =>
  queryOptions({
    queryKey: ["app", id],
    queryFn: () => answer<CatalogEntry>(api.apps[":id"].$get({ param: { id } })),
    staleTime: freshFor(CATALOG_FRESH),
  });

export const readmeQuery = (id: string) =>
  queryOptions({
    queryKey: ["readme", id],
    queryFn: () => answer<Readme>(api.apps[":id"].readme.$get({ param: { id } })),
    staleTime: freshFor(10 * MINUTE),
  });

/** Size and checksum of what installing would download; costs an API request like the releases */
export const downloadQuery = (id: string) =>
  queryOptions({
    queryKey: ["download", id],
    queryFn: () => answer<DownloadInfo>(api.apps[":id"].download.$get({ param: { id } })),
  });

export const releasesQuery = (id: string) =>
  queryOptions({
    queryKey: ["releases", id],
    queryFn: () => answer<ReleasesResult>(api.apps[":id"].releases.$get({ param: { id } })),
    staleTime: freshFor(10 * MINUTE),
  });

/** The Server-Sent Events of the service; EventSource cannot send headers, so the token goes in the query */
export const eventsUrl = () => `/api/events?token=${encodeURIComponent(session.token)}`;
