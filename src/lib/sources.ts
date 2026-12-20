import { queryOptions, useMutation, useQueryClient } from "@tanstack/react-query";
import type { InstalledApp } from "../../shared/installed.ts";
import type { ScanItem } from "../../shared/scan.ts";
import type { GithubPreview } from "../../shared/sources.ts";
import { answer, api } from "./api.ts";
import { installedQuery } from "./installed.ts";

/** "Add from GitHub" and adopting AppImages on disk (PLAN.md, `POST /api/sources/github/preview`, `/api/scan`) */

/** `github.com/owner/repo` in any form a browser's address bar gives it */
export const isGithubLink = (text: string) =>
  /^(?:https?:\/\/)?(?:www\.)?github\.com\/[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+/.test(text.trim());

export const usePreview = () =>
  useMutation({
    mutationFn: (url: string) => answer<GithubPreview>(api.sources.github.preview.$post({ json: { url } })),
  });

export const scanQuery = queryOptions({
  queryKey: ["scan"],
  queryFn: () => answer<ScanItem[]>(api.scan.$get()),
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
