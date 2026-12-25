import type { Settings, SettingsUpdate } from "../../shared/settings.ts";
import type { Context } from "../context.ts";
import { type HandlerResult, opensAppImages, setOpensAppImages } from "../handler/index.ts";
import { installTimer, removeTimer, type TimerResult, timerInstalled } from "../timer/index.ts";
import { timerCommand } from "../timer/link.ts";
import { isRefused, readSettings, writeSettings } from "./index.ts";

/** The settings as the interface and `laden settings` show them: the token only as set or not */
export function settingsView(ctx: Context): Settings {
  const { githubToken, ...rest } = readSettings(ctx.db, ctx.paths.home);
  const tokens = [ctx.env.IMAGELADEN_GITHUB_TOKEN, githubToken].flatMap((token) => (token ? [token] : []));
  return {
    ...rest,
    githubToken: {
      set: githubToken !== null,
      fromEnvironment: Boolean(ctx.env.IMAGELADEN_GITHUB_TOKEN),
      // Only when none is left to use (createGithubContext)
      refused: tokens.length > 0 && tokens.every((token) => isRefused(ctx.db, token)),
    },
    dailyCheck: timerInstalled(ctx),
    openAppImages: opensAppImages(ctx),
    home: ctx.paths.home,
  };
}

/**
 * Stores a change; `dailyCheck` sets the timer up or takes it away, `openAppImages` makes Imageladen the default
 * for AppImage files or gives them back to the app before
 */
export function applySettings(
  ctx: Context,
  update: SettingsUpdate,
): { settings: Settings; timer?: TimerResult; handler?: HandlerResult } {
  const { dailyCheck, openAppImages, ...stored } = update;
  writeSettings(ctx.db, stored);
  const timer =
    dailyCheck === undefined || dailyCheck === timerInstalled(ctx)
      ? undefined
      : dailyCheck
        ? installTimer(ctx, timerCommand(ctx))
        : removeTimer(ctx);
  // Off always runs: Imageladen can still be the default for one of the types while the setting reads off
  const handler =
    openAppImages === undefined || (openAppImages && opensAppImages(ctx))
      ? undefined
      : setOpensAppImages(ctx, openAppImages);
  return { settings: settingsView(ctx), ...(timer ? { timer } : {}), ...(handler ? { handler } : {}) };
}
