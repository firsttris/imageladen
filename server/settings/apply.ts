import type { Settings, SettingsUpdate } from "../../shared/settings.ts";
import type { Context } from "../context.ts";
import { installTimer, removeTimer, type TimerResult, timerInstalled } from "../timer/index.ts";
import { timerCommand } from "../timer/link.ts";
import { readSettings, writeSettings } from "./index.ts";

/** The settings as the interface and `laden settings` show them: the token only as set or not */
export function settingsView(ctx: Context): Settings {
  const { githubToken, ...rest } = readSettings(ctx.db, ctx.paths.home);
  return {
    ...rest,
    githubToken: { set: githubToken !== null, fromEnvironment: Boolean(ctx.env.IMAGELADEN_GITHUB_TOKEN) },
    dailyCheck: timerInstalled(ctx),
    home: ctx.paths.home,
  };
}

/** Stores a change; `dailyCheck` sets the timer up or takes it away */
export function applySettings(
  ctx: Context,
  update: SettingsUpdate,
): { settings: Settings; timer?: TimerResult } {
  const { dailyCheck, ...stored } = update;
  writeSettings(ctx.db, stored);
  const timer =
    dailyCheck === undefined || dailyCheck === timerInstalled(ctx)
      ? undefined
      : dailyCheck
        ? installTimer(ctx, timerCommand(ctx))
        : removeTimer(ctx);
  return { settings: settingsView(ctx), ...(timer ? { timer } : {}) };
}
