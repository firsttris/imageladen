import { isAbsolute, join, normalize } from "node:path";
import { EXIT } from "../../shared/exit-codes.ts";
import { type Settings, type SettingsUpdate, settingsUpdateSchema } from "../../shared/settings.ts";
import type { Context } from "../context.ts";
import { bringsRefusedToken } from "../github/index.ts";
import { applySettings, settingsView } from "../settings/apply.ts";
import { runScheduled } from "../updater/scheduled.ts";
import { EXIT_OF } from "./failure.ts";
import { failure, type Outcome, success, usage } from "./output.ts";

export const settingsHelp = `usage: laden settings [set <key> <value> | unset <key>] [--json]

Shows or changes the settings the interface's settings page shows. The GitHub token is stored but never
printed; IMAGELADEN_GITHUB_TOKEN in the environment wins over it.

keys:
  github-token    a GitHub token (raises the limit of 60 requests an hour); unset removes it
  default-mode    the update mode of newly installed apps: auto, notify or manual
  scan-folders    folders the scan looks into besides ~/Applications, separated by ":"
  install-folder  where new apps go, each in a folder of its own (installed apps stay)
  notifications   on or off: a desktop notification after the daily check
  daily-check     on or off: the systemd user timer that runs "laden update --scheduled" once a day
  own-window      on or off: the interface in its own window (needs a Chromium browser) or a browser tab
  language        en, de or system: the language of the interface and the notifications
  theme           light, dark or system: the colours of the interface
  open-appimages  on or off: Imageladen as the default app for AppImage files (in ~/.config/mimeapps.list)

examples:
  laden settings --json
  laden settings set default-mode notify
  laden settings set scan-folders ~/Downloads:~/Software
  laden settings set daily-check on
  laden settings unset github-token`;

const onOff = (value: string) => (value === "on" ? true : value === "off" ? false : undefined);

/** A leading ~ as the home folder: the shell expands only the first one of `~/a:~/b` */
const expandHome = (path: string, home: string) =>
  path === "~" || path.startsWith("~/") ? join(home, path.slice(1)) : path;

/** Each key's text form turned into the update the API takes; undefined for a value that does not fit */
const PARSE: Record<string, (value: string, home: string) => SettingsUpdate | undefined> = {
  "github-token": (value) => ({ githubToken: value }),
  "default-mode": (value) => ({ defaultMode: value as SettingsUpdate["defaultMode"] }),
  "scan-folders": (value, home) => {
    const folders = value
      .split(":")
      .filter(Boolean)
      .map((folder) => expandHome(folder, home));
    return folders.every(isAbsolute) ? { scanFolders: folders } : undefined;
  },
  "install-folder": (value, home) => {
    const folder = normalize(expandHome(value, home)).replace(/(.)\/$/, "$1");
    return isAbsolute(folder) ? { installFolder: folder } : undefined;
  },
  notifications: (value) => (onOff(value) === undefined ? undefined : { notifications: onOff(value) }),
  "daily-check": (value) => (onOff(value) === undefined ? undefined : { dailyCheck: onOff(value) }),
  "own-window": (value) => (onOff(value) === undefined ? undefined : { ownWindow: onOff(value) }),
  language: (value) => ({ language: value as SettingsUpdate["language"] }),
  theme: (value) => ({ theme: value as SettingsUpdate["theme"] }),
  "open-appimages": (value) => (onOff(value) === undefined ? undefined : { openAppImages: onOff(value) }),
};

const settingsText = (settings: Settings) =>
  [
    `github-token    ${settings.githubToken.fromEnvironment ? "from IMAGELADEN_GITHUB_TOKEN" : settings.githubToken.set ? "set" : "not set"}${settings.githubToken.refused ? " (refused by GitHub: expired or revoked)" : ""}`,
    `default-mode    ${settings.defaultMode}`,
    `scan-folders    ${settings.scanFolders.join(":")}`,
    `install-folder  ${settings.installFolder}`,
    `notifications   ${settings.notifications ? "on" : "off"}`,
    `daily-check     ${settings.dailyCheck ? "on" : "off"}`,
    `own-window      ${settings.ownWindow ? "on" : "off"}`,
    `language        ${settings.language}`,
    `theme           ${settings.theme}`,
    `open-appimages  ${settings.openAppImages === null ? "off (Imageladen is not set up yet)" : settings.openAppImages ? "on" : "off"}`,
  ].join("\n");

async function change(ctx: Context, update: SettingsUpdate): Promise<Outcome> {
  if (await bringsRefusedToken(ctx, update))
    return failure("token_refused", EXIT.error, "GitHub does not accept this token; nothing was changed");
  const { settings, timer, handler } = applySettings(ctx, update);
  if (handler && !handler.ok) return failure(handler.code, EXIT.error, handler.output);
  if (timer && !timer.ok)
    return failure("timer_failed", EXIT.error, `the timer could not be set up: ${timer.output.trim()}`);
  const note =
    settings.dailyCheck && timer?.ok && !timer.running
      ? "\n(the timer is set up and starts with the next login)"
      : "";
  return success(settings, settingsText(settings) + note);
}

export async function settingsCommand(ctx: Context, args: { ref: string[] }): Promise<Outcome> {
  const [action, key, value, ...extra] = args.ref;
  if (action === undefined) {
    const settings = settingsView(ctx);
    return success(settings, settingsText(settings));
  }
  if (key === undefined || !Object.hasOwn(PARSE, key))
    return usage(`unknown key: ${key ?? ""}\n\n${settingsHelp}`);
  if (action === "unset" && value === undefined)
    return key === "github-token"
      ? change(ctx, { githubToken: null })
      : usage("only github-token can be unset");
  if (action !== "set" || value === undefined || extra.length > 0) return usage(settingsHelp);
  const parsed = settingsUpdateSchema.safeParse(PARSE[key]?.(value, ctx.paths.home));
  if (!parsed.success || Object.keys(parsed.data).length === 0)
    return usage(`not a value for ${key}: ${value}\n\n${settingsHelp}`);
  return change(ctx, parsed.data);
}

/** `laden update --scheduled`, what the timer runs: every app by its mode, with a notification */
export async function scheduledCommand(ctx: Context): Promise<Outcome> {
  const run = await runScheduled(ctx);
  const text = [
    ...run.updated.map((item) => `${item.app} ${item.from} → ${item.to}`),
    ...run.available.map((item) => `${item.app}: ${item.latest} available`),
    ...[...run.failed, ...run.unchecked].map((item) => `${item.app}: ${item.code}`),
    ...run.choose.map(
      (item) =>
        `${item.app}: ${item.latest} has several AppImages for this machine; choose one with laden update ${item.app} --asset:\n${item.candidates.map((name) => `  ${name}`).join("\n")}`,
    ),
  ].join("\n");
  // With this exit code the unit tries again later (server/timer): the network is often not up yet when the timer
  // catches up on a day
  const offline = [...run.failed, ...run.unchecked].some((item) => EXIT_OF[item.code] === EXIT.network);
  const exit = offline ? EXIT.network : EXIT.error;
  if (run.failed.length > 0) return { ok: false, code: "update_failed", exit, message: text, details: run };
  if (offline) return { ok: false, code: "check_failed", exit, message: text, details: run };
  return success(run, text || "everything is up to date");
}
