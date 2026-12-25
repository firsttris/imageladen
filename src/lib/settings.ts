import { queryOptions, useMutation, useQueryClient } from "@tanstack/react-query";
import type { Settings, SettingsUpdate } from "../../shared/settings.ts";
import { answer, api, freshFor } from "./api.ts";

/** The settings page (PLAN.md, `GET /api/settings`, `PUT /api/settings`) */

/** `running: false` after turning the daily check on: set up, but systemd starts it only with the next login */
export type SavedSettings = Settings & { running?: boolean };

export const settingsQuery = queryOptions({
  queryKey: ["settings"],
  queryFn: () => answer<Settings>(api.settings.$get()),
  staleTime: freshFor(60 * 1000),
});

/** Saves a change; the page is read again afterwards, also when the timer was refused and the rest stored */
export function useSaveSettings() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (update: SettingsUpdate) => answer<SavedSettings>(api.settings.$put({ json: update })),
    // The scan looks through the folders set here
    onSettled: () =>
      Promise.all(
        [settingsQuery.queryKey, ["scan"]].map((queryKey) => client.invalidateQueries({ queryKey })),
      ),
  });
}
