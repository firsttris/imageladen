import { queryOptions, useMutation, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import type { ApiError } from "../../shared/errors.ts";
import {
  type InstalledApp,
  type Progress,
  progressSchema,
  type UpdateMode,
  type UpdateStatus,
  type VersionRequest,
} from "../../shared/installed.ts";
import { type Answer, api, eventsUrl } from "./api.ts";

async function answer<T>(response: Promise<{ ok: boolean; json(): Promise<unknown> }>): Promise<Answer<T>> {
  const res = await response;
  const body = await res.json().catch(() => undefined);
  return res.ok
    ? { ok: true, data: body as T }
    : { ok: false, error: (body as ApiError) ?? { code: "internal" } };
}

export const installedQuery = queryOptions({
  queryKey: ["installed"],
  queryFn: () => answer<InstalledApp[]>(api.installed.$get()),
});

const jobsQuery = queryOptions({
  queryKey: ["jobs"],
  queryFn: async () => ((await (await api.jobs.$get()).json()) as Progress[]) ?? [],
});

/**
 * The progress of every install, live: what runs already, then each event of the service. A finished install
 * refreshes the list of installed apps.
 */
export function useProgress(): Record<string, Progress> {
  const client = useQueryClient();
  const [progress, setProgress] = useState<Record<string, Progress>>({});
  useEffect(() => {
    client
      .fetchQuery(jobsQuery)
      .then((jobs) =>
        setProgress((known) => ({ ...Object.fromEntries(jobs.map((job) => [job.app, job])), ...known })),
      );
    const source = new EventSource(eventsUrl());
    source.addEventListener("progress", (event) => {
      const parsed = progressSchema.safeParse(JSON.parse((event as MessageEvent).data));
      if (!parsed.success) return;
      setProgress((known) => ({ ...known, [parsed.data.app]: parsed.data }));
      if (parsed.data.phase === "done") client.invalidateQueries({ queryKey: installedQuery.queryKey });
    });
    return () => source.close();
  }, [client]);
  return progress;
}

export function useInstall() {
  return useMutation({
    mutationFn: (request: { app: string; version?: string; asset?: string }) =>
      answer<{ app: string; version: string }>(api.installed.$post({ json: request })),
  });
}

export function useRemove() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => answer<InstalledApp>(api.installed[":id"].$delete({ param: { id } })),
    onSuccess: () => client.invalidateQueries({ queryKey: installedQuery.queryKey }),
  });
}

export const useOpen = () =>
  useMutation({
    mutationFn: (id: string) => answer<unknown>(api.installed[":id"].open.$post({ param: { id } })),
  });

export const useCancel = () =>
  useMutation({ mutationFn: (app: string) => answer<unknown>(api.jobs[":app"].$delete({ param: { app } })) });

/** Refreshes the list after a change that answered at once; a job refreshes it when it is done */
function useRefresh() {
  const client = useQueryClient();
  return () => client.invalidateQueries({ queryKey: installedQuery.queryKey });
}

/** The update check: on opening the page answered from the last check of the day, forced by the button */
export function useCheckUpdates() {
  const refresh = useRefresh();
  return useMutation({
    mutationFn: (force: boolean) => answer<UpdateStatus[]>(api.updates.check.$post({ json: { force } })),
    onSuccess: refresh,
  });
}

export function useUpdate() {
  const refresh = useRefresh();
  return useMutation({
    mutationFn: (id: string) =>
      answer<{ app: string; version: string | null }>(api.installed[":id"].update.$post({ param: { id } })),
    onSuccess: refresh,
  });
}

export const useUpdateAll = () =>
  useMutation({ mutationFn: () => answer<{ apps: string[] }>(api.updates.$post()) });

export function useSwitchVersion() {
  const refresh = useRefresh();
  return useMutation({
    mutationFn: ({ id, ...json }: { id: string } & VersionRequest) =>
      answer<{ app: string; version: string }>(api.installed[":id"].version.$post({ param: { id }, json })),
    onSuccess: refresh,
  });
}

export function useSetMode() {
  const refresh = useRefresh();
  return useMutation({
    mutationFn: ({ id, mode }: { id: string; mode: UpdateMode }) =>
      answer<InstalledApp>(api.installed[":id"].$patch({ param: { id }, json: { mode } })),
    onSuccess: refresh,
  });
}
