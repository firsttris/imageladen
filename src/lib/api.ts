import { queryOptions } from "@tanstack/react-query";
import { hc } from "hono/client";
import type { ApiType } from "../../server/api/app.ts";
import { takeToken } from "./token.ts";

const token = takeToken(window.location, window.history, window.sessionStorage);

/** The typed Hono client; every request carries the token of this start */
export const api = hc<ApiType>("/api", { headers: () => ({ authorization: `Bearer ${token}` }) });

export const versionQuery = queryOptions({
  queryKey: ["version"],
  queryFn: async () => (await api.version.$get()).json(),
  staleTime: Number.POSITIVE_INFINITY,
});
