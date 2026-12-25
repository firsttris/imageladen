import { queryOptions, useMutation, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import {
  type InstalledApp,
  type Progress,
  progressSchema,
  type UpdateMode,
  type UpdateStatus,
  type VersionRequest,
} from "../../shared/installed.ts";
import { answer, api, CATALOG_KEYS, eventsUrl } from "./api.ts";

export const installedQuery = queryOptions({
  queryKey: ["installed"],
  queryFn: () => answer<InstalledApp[]>(api.installed.$get()),
});

const jobsQuery = queryOptions({
  queryKey: ["jobs"],
  // Without an answer (a window whose key is no longer valid) there is no progress to show; the page says why
  queryFn: async () => {
    const jobs = await answer<Progress[]>(api.jobs.$get());
    return jobs.ok ? jobs.data : [];
  },
});

/** The browser connects again by itself after about three seconds; only what lasts longer is worth a notice */
const LOST_AFTER_MS = 5000;

/**
 * The progress of every install, live: what runs already, then each event of the service. A finished install
 * refreshes the list of installed apps. `lost` while the connection is gone; once it is back everything shown is
 * read again, as the events of the time between are missing.
 */
export function useProgress(): { progress: Record<string, Progress>; lost: boolean } {
  const client = useQueryClient();
  const [progress, setProgress] = useState<Record<string, Progress>>({});
  const [lost, setLost] = useState(false);
  useEffect(() => {
    const readJobs = async () =>
      Object.fromEntries((await client.fetchQuery(jobsQuery)).map((job) => [job.app, job]));
    readJobs().then((jobs) => setProgress((known) => ({ ...jobs, ...known })));
    // The jobs read after a reconnect may be older than an event that came meanwhile: the event counts
    const heard = new Map<string, Progress>();
    const source = new EventSource(eventsUrl());
    source.addEventListener("progress", (event) => {
      const parsed = progressSchema.safeParse(JSON.parse((event as MessageEvent).data));
      if (!parsed.success) return;
      heard.set(parsed.data.app, parsed.data);
      setProgress((known) => ({ ...known, [parsed.data.app]: parsed.data }));
      if (parsed.data.phase === "done") client.invalidateQueries({ queryKey: installedQuery.queryKey });
    });
    // The service answers from the catalog it has and fetches a newer one behind that
    source.addEventListener("catalog", () => {
      for (const queryKey of CATALOG_KEYS) client.invalidateQueries({ queryKey });
    });
    const connection = { opened: false, broken: false, timer: 0 };
    source.addEventListener("open", () => {
      window.clearTimeout(connection.timer);
      setLost(false);
      if (connection.broken) {
        heard.clear();
        client.invalidateQueries();
        readJobs().then((jobs) => setProgress({ ...jobs, ...Object.fromEntries(heard) }));
      }
      Object.assign(connection, { opened: true, broken: false });
    });
    source.addEventListener("error", () => {
      // Refused from the start: the window's key is not valid, which the page's own requests say
      if (!connection.opened && source.readyState === EventSource.CLOSED) return;
      if (connection.broken) return;
      connection.broken = true;
      connection.timer = window.setTimeout(() => setLost(true), LOST_AFTER_MS);
    });
    return () => {
      window.clearTimeout(connection.timer);
      source.close();
    };
  }, [client]);
  return { progress, lost };
}

/** An install job that started; `recognised` when an adopted app turned out to be this repository's release */
export type InstallStarted = { app: string; version: string; recognised?: { name: string; version: string } };

export function useInstall() {
  return useMutation({
    mutationFn: (request: { app: string; version?: string; asset?: string }) =>
      answer<InstallStarted>(api.installed.$post({ json: request })),
  });
}

export function useRemove() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => answer<InstalledApp>(api.installed[":id"].$delete({ param: { id } })),
    onSuccess: () => client.invalidateQueries({ queryKey: installedQuery.queryKey }),
  });
}

/** Starts an app; after `fuse_missing` again with `extractAndRun`, which needs no FUSE */
export const useOpen = () =>
  useMutation({
    mutationFn: ({ id, extractAndRun }: { id: string; extractAndRun?: boolean }) =>
      answer<unknown>(api.installed[":id"].open.$post({ param: { id }, json: { extractAndRun } })),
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
    // `asset`: the file chosen when the release has several (`ambiguous_asset`)
    mutationFn: ({ id, asset }: { id: string; asset?: string }) =>
      answer<{ app: string; version: string | null }>(
        api.installed[":id"].update.$post({ param: { id }, json: asset ? { asset } : {} }),
      ),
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

/** Deletes the versions besides the active and the pinned one */
export function useDropOldVersions() {
  const refresh = useRefresh();
  return useMutation({
    mutationFn: (id: string) =>
      answer<{ freed: number }>(api.installed[":id"].versions.$delete({ param: { id } })),
    onSuccess: refresh,
  });
}

/** Whether an app starts without access to the user's files */
export function useSetSandbox() {
  const refresh = useRefresh();
  return useMutation({
    mutationFn: ({ id, on }: { id: string; on: boolean }) =>
      answer<InstalledApp>(api.installed[":id"].sandbox.$put({ param: { id }, json: { on } })),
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
