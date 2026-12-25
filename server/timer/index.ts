import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import type { Context } from "../context.ts";

/**
 * The daily update check (PLAN.md, "Background updates"): a systemd user timer that runs
 * `laden update --scheduled`. Only user units, never system-wide. `Persistent=true` catches up on a day the
 * computer was off; the random delay keeps all installations from asking GitHub at the same minute.
 */

export const TIMER = "imageladen-update.timer";
export const SERVICE = "imageladen-update.service";

/** One argument of `ExecStart=`, quoted as systemd.syntax(7) and systemd.unit(5) ask: `%` and `$` doubled */
export const unitArgument = (arg: string) =>
  `"${arg.replace(/\\/g, "\\\\").replace(/"/g, '\\"').replace(/%/g, "%%").replace(/\$/g, "$$$$")}"`;

/**
 * The AppImage this program runs from (`APPIMAGE`, set by the AppImage runtime). The runtime sets `APPIMAGE` and
 * `APPDIR` for every process below it, so they are this program's own only when it runs from inside `APPDIR`;
 * otherwise they came from another AppImage that started it, such as a terminal.
 */
export function ownAppImage(
  env: Record<string, string | undefined>,
  exec = process.execPath,
): string | undefined {
  const insideAppDir = !env.APPDIR || exec.startsWith(`${env.APPDIR.replace(/\/+$/, "")}/`);
  return env.APPIMAGE && insideAppDir ? env.APPIMAGE : undefined;
}

/** How this program is started again: its own AppImage, the compiled binary, or Bun with the entry script */
export function selfCommand(
  env: Record<string, string | undefined>,
  main = Bun.main,
  exec = process.execPath,
): string[] {
  const image = ownAppImage(env, exec);
  if (image) return [image];
  return /\.[cm]?[jt]s$/.test(main) ? [exec, main] : [exec];
}

/**
 * A user unit cannot wait for the network: `network-online.target` belongs to the system's manager. When the check
 * finds none it ends with exit code 5, and systemd starts it again ten minutes later, six times at most. Other
 * errors, such as a file whose checksum is wrong, are the same ten minutes later and wait for the next day.
 */
export const serviceUnit = (command: string[]) => `[Unit]
Description=Imageladen: check for updates of the installed AppImages
StartLimitIntervalSec=3h
StartLimitBurst=6

[Service]
Type=oneshot
Restart=on-failure
RestartPreventExitStatus=1 2 3 4
RestartSec=10min
ExecStart=${[...command, "update", "--scheduled"].map(unitArgument).join(" ")}
`;

export const timerUnit = `[Unit]
Description=Imageladen: daily update check

[Timer]
OnCalendar=daily
Persistent=true
RandomizedDelaySec=1h

[Install]
WantedBy=timers.target
`;

export type TimerResult =
  { ok: true; running: boolean } | { ok: false; code: "timer_failed"; output: string };

const files = (ctx: Context) => ({
  service: join(ctx.paths.userUnits, SERVICE),
  timer: join(ctx.paths.userUnits, TIMER),
  /** The link `systemctl enable` makes; removed by hand too, so a failed disable leaves nothing dangling */
  wants: join(ctx.paths.userUnits, "timers.target.wants", TIMER),
});

export const timerInstalled = (ctx: Context) => existsSync(files(ctx).timer);

const removeUnits = (ctx: Context) => {
  for (const file of Object.values(files(ctx))) rmSync(file, { force: true });
};

/**
 * Writes the units, enables the timer and starts it. Enabling only links files, so it works without a running
 * user manager (a container, a login over SSH); starting needs one, and when it fails the timer is set up
 * and runs from the next login (`running: false`). Without systemctl, or when it refuses to enable, the units
 * are taken away again and the error is `timer_failed`.
 */
export function installTimer(ctx: Context, command: string[]): TimerResult {
  const { service, timer } = files(ctx);
  mkdirSync(ctx.paths.userUnits, { recursive: true });
  writeFileSync(service, serviceUnit(command));
  writeFileSync(timer, timerUnit);
  const enable = ctx.run("systemctl", ["--user", "enable", TIMER]);
  if (!enable.ok) {
    removeUnits(ctx);
    return {
      ok: false,
      code: "timer_failed",
      output: enable.missing ? "systemctl not found" : enable.output,
    };
  }
  const reload = ctx.run("systemctl", ["--user", "daemon-reload"]);
  const start = reload.ok && ctx.run("systemctl", ["--user", "start", TIMER]).ok;
  return { ok: true, running: start };
}

/**
 * Writes a service unit of an earlier version again, with the command it has; runs in the version an update
 * brought, which knows what its own units look like
 */
export function renewTimer(ctx: Context): void {
  const { service, timer } = files(ctx);
  if (!existsSync(timer) || !existsSync(service)) return;
  const current = readFileSync(service, "utf8");
  const command = /^ExecStart=.*$/m.exec(current)?.[0];
  if (!command) return;
  const renewed = serviceUnit([]).replace(/^ExecStart=.*$/m, () => command);
  if (renewed === current) return;
  writeFileSync(service, renewed);
  ctx.run("systemctl", ["--user", "daemon-reload"]);
}

/** Stops and disables the timer where systemd can, and removes its units in any case */
export function removeTimer(ctx: Context): TimerResult {
  ctx.run("systemctl", ["--user", "disable", "--now", TIMER]);
  removeUnits(ctx);
  ctx.run("systemctl", ["--user", "daemon-reload"]);
  return { ok: true, running: false };
}
