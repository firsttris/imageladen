import { queryOptions, useMutation, useQueryClient } from "@tanstack/react-query";
import type { InstalledApp } from "../../shared/installed.ts";
import type { ScanItem } from "../../shared/scan.ts";
import type { GithubPreview } from "../../shared/sources.ts";
import { answer, api, freshFor } from "./api.ts";
import { installedQuery } from "./installed.ts";

/** "Add from GitHub" and adopting AppImages on disk (PLAN.md, `POST /api/sources/github/preview`, `/api/scan`) */

export const usePreview = () =>
  useMutation({
    mutationFn: (url: string) => answer<GithubPreview>(api.sources.github.preview.$post({ json: { url } })),
  });

export const scanQuery = queryOptions({
  queryKey: ["scan"],
  queryFn: () => answer<ScanItem[]>(api.scan.$get()),
  // Reads every AppImage on disk; adopting asks for it again
  staleTime: freshFor(60 * 1000),
});

export function useAdopt() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (path: string) => answer<InstalledApp>(api.scan.adopt.$post({ json: { path } })),
    onSuccess: () =>
      Promise.all([
        client.invalidateQueries({ queryKey: scanQuery.queryKey }),
        client.invalidateQueries({ queryKey: installedQuery.queryKey }),
      ]),
  });
}
