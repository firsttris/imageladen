import type { Context } from "../context.ts";
import { tidyUp } from "../housekeeping.ts";
import { type NotificationKey, notify } from "../notify.ts";
import { getInstalled } from "../registry/index.ts";
import { alreadyTold, readSettings } from "../settings/index.ts";
import { renewTimer } from "../timer/index.ts";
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
  /** Not checked, as GitHub could not be asked */
  unchecked: { app: string; code: string }[];
};

export async function runScheduled(ctx: Context): Promise<ScheduledRun> {
  tidyUp(ctx);
  renewTimer(ctx);
  const statuses = await checkUpdates(ctx);
  const run: ScheduledRun = { updated: [], available: [], failed: [], choose: [], unchecked: [] };
  run.unchecked = statuses.flatMap(({ app, error }) => (error ? [{ app, code: error }] : []));
  for (const status of statuses.filter((item) => item.available && item.latest && !item.error)) {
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
    // A run that could not ask about every app is repeated minutes later (server/timer): each thing is said once
    const tell = (key: NotificationKey, items: { app: string }[]) => {
      const news = items.filter((item) => !alreadyTold(ctx.db, `${key}:${JSON.stringify(item)}`));
      const names = news.map((item) => getInstalled(ctx.db, item.app)?.name ?? item.app);
      if (names.length > 0) notify(ctx, key, { apps: names.join(", ") });
    };
    tell("notify_updated", run.updated);
    tell("notify_available", run.available);
    tell("notify_failed", run.failed);
    tell("notify_choose", run.choose);
  }
  return run;
}
