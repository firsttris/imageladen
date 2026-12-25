import de from "../messages/de.json" with { type: "json" };
import en from "../messages/en.json" with { type: "json" };
import type { Context } from "./context.ts";
import { readSettings } from "./settings/index.ts";

/**
 * Desktop notifications through notify-send (PLAN.md, "Notifications"), in the language of the settings, else of the
 * session. The
 * texts are the interface's own (`messages/*.json`); Paraglide's compiled messages exist only in the Vite build.
 */

export type NotificationKey = "notify_available" | "notify_updated" | "notify_failed" | "notify_choose";

/** German when LC_ALL, LC_MESSAGES or LANG says so, else English, the base language */
export const localeOf = (env: Record<string, string | undefined>) =>
  (env.LC_ALL || env.LC_MESSAGES || env.LANG || "").toLowerCase().startsWith("de") ? "de" : "en";

export const notificationText = (key: NotificationKey, params: Record<string, string>, locale: "en" | "de") =>
  (locale === "de" ? de : en)[key].replace(/\{(\w+)\}/g, (_, name: string) => params[name] ?? "");

/** Sends one notification; a desktop without notify-send just gets none */
export function notify(ctx: Context, key: NotificationKey, params: Record<string, string>): void {
  const { language } = readSettings(ctx.db, ctx.paths.home);
  const locale = language === "system" ? localeOf(ctx.env) : language;
  ctx.run("notify-send", [
    "--app-name=Imageladen",
    (locale === "de" ? de : en).notify_title,
    notificationText(key, params, locale),
  ]);
}
