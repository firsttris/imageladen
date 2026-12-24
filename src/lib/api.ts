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
  const res = await response;
  if (res.ok) return { ok: true, data: (await res.json()) as T };
  const parsed = apiErrorSchema.safeParse(await res.json().catch(() => undefined));
  return { ok: false, error: parsed.success ? parsed.data : { code: "internal" } };
}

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
});

export const categoriesQuery = queryOptions({
  queryKey: ["categories"],
  queryFn: () => answer<Record<string, number>>(api.categories.$get()),
});

export const catalogQuery = (query: SearchQuery) =>
  queryOptions({
    queryKey: ["catalog", query],
    queryFn: () => answer<SearchResult>(api.catalog.$get({ query: stringify(query) })),
  });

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
  });

export const readmeQuery = (id: string) =>
  queryOptions({
    queryKey: ["readme", id],
    queryFn: () => answer<Readme>(api.apps[":id"].readme.$get({ param: { id } })),
    staleTime: 10 * 60 * 1000,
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
    staleTime: 10 * 60 * 1000,
  });

/** The Server-Sent Events of the service; EventSource cannot send headers, so the token goes in the query */
export const eventsUrl = () => `/api/events?token=${encodeURIComponent(session.token)}`;
