import type { Asset } from "../../shared/github.ts";
import type { InstalledApp } from "../../shared/installed.ts";
import type { DemoDeps } from "./deps.ts";

/** The demo's installed apps and the jobs that change them, shared by the routes */
export function demoApps(deps: DemoDeps) {
  const now = () => deps.now().toISOString();
  const find = (id: string) => deps.store.read().installed.find((app) => app.id === id);
  const save = (app: InstalledApp) =>
    deps.store.write((state) => ({
      ...state,
      installed: [app, ...state.installed.filter((item) => item.id !== app.id)],
    }));
  /** Downloads the file now and records the version once the job, there to watch, is done */
  const run = (id: string, chosen: { tag: string; asset: Asset }, record: () => InstalledApp) => {
    const started = deps.jobs.start(id, chosen.asset.size ?? 0, () => {
      save(record());
      return chosen.tag;
    });
    if (started) deps.download(chosen.asset.url);
    return started;
  };
  return {
    now,
    find,
    save,
    run,
    busy: (id: string) => ({ code: "busy", params: { app: id } }),
    notInstalled: (id: string) => ({ code: "not_installed", params: { app: id } }),
  };
}
