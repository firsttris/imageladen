import type { Context } from "../context.ts";
import { tidyUp } from "../housekeeping.ts";
import { notify } from "../notify.ts";
import { getInstalled } from "../registry/index.ts";
import { readSettings } from "../settings/index.ts";
import { checkUpdates, update } from "./index.ts";

/**
 * What the daily timer runs (`laden update --scheduled`): every app is checked, then its mode decides. `auto`
 * installs, `notify` is named in a notification, `manual` is left alone. Pinned apps never update. An `auto` app
 * whose release has several files and no remembered choice that settles it is not guessed: the notification asks
 * to choose (`choose`).
 */
export type ScheduledRun = {
  updated: { app: string; from: string; to: string }[];
  available: { app: string; latest: string }[];
  failed: { app: string; code: string }[];
  choose: { app: string; latest: string; candidates: string[] }[];
};

export async function runScheduled(ctx: Context): Promise<ScheduledRun> {
  tidyUp(ctx);
  const statuses = await checkUpdates(ctx);
  const run: ScheduledRun = { updated: [], available: [], failed: [], choose: [] };
  for (const status of statuses.filter((item) => item.available && item.latest)) {
    const mode = getInstalled(ctx.db, status.app)?.mode;
    if (mode === "notify") run.available.push({ app: status.app, latest: status.latest ?? "" });
    if (mode !== "auto") continue;
    const result = await update(ctx, status.app);
    if ("ok" in result && result.code === "ambiguous_asset")
      run.choose.push({
        app: status.app,
        latest: status.latest ?? "",
        candidates: (result.candidates ?? []).map((candidate) => candidate.name),
      });
    else if ("ok" in result) run.failed.push({ app: status.app, code: result.code });
    else if (result.to) run.updated.push({ app: status.app, from: result.from, to: result.to });
  }
  if (readSettings(ctx.db, ctx.paths.home).notifications) {
    const names = (apps: { app: string }[]) =>
      apps.map((item) => getInstalled(ctx.db, item.app)?.name ?? item.app).join(", ");
    if (run.updated.length > 0) notify(ctx, "notify_updated", { apps: names(run.updated) });
    if (run.available.length > 0) notify(ctx, "notify_available", { apps: names(run.available) });
    if (run.failed.length > 0) notify(ctx, "notify_failed", { apps: names(run.failed) });
    if (run.choose.length > 0) notify(ctx, "notify_choose", { apps: names(run.choose) });
  }
  return run;
}
