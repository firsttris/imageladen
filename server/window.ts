import { spawn, spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import { join } from "node:path";

/**
 * The interface in its own window (PLAN.md, "First start and system integration"), the way Speicherstadt/abgeholt
 * does it (src/server/window.ts there): an installed Chromium browser in app mode (`--app=URL`, no address bar or
 * tabs, its own taskbar entry), with a profile of its own in the data folder that keeps size and position and
 * stays apart from the user's browser. Without a Chromium browser, or with the setting "open as a tab", the
 * default browser opens a tab. A Flatpak comes last: under Wayland it reports its own app id, so the taskbar would
 * show the browser's icon.
 */

const SNAP_CHROMIUM = "/snap/bin/chromium";

/** Chromium browsers installed from packages, the usual places on Linux */
export const BROWSERS = [
  "/usr/bin/google-chrome-stable",
  "/usr/bin/google-chrome",
  "/opt/google/chrome/chrome",
  "/usr/bin/microsoft-edge",
  "/usr/bin/brave-browser",
  "/usr/bin/chromium",
  // Before chromium-browser, which on Ubuntu is only a wrapper that starts the snap
  SNAP_CHROMIUM,
  "/usr/bin/chromium-browser",
];

/** The same as Flatpaks; only for the window, which needs no remote control */
export const FLATPAKS = [
  "com.google.Chrome",
  "com.microsoft.Edge",
  "com.brave.Browser",
  "org.chromium.Chromium",
];

/** The window's class under X11, the StartupWMClass of the start menu entry (packaging/imageladen.desktop) */
export const WINDOW_CLASS = "Imageladen";

/**
 * Under Wayland, Chrome ignores `--class` and names the window after the address and the profile
 * (`chrome-<host>__<path>-Default`); the interface always opens at `/` (startUrl), so the name is fixed.
 */
export const WAYLAND_APP_ID = "chrome-127.0.0.1__-Default";

/**
 * The StartupWMClass for this session, so the taskbar puts the window under Imageladen's icon; undefined
 * outside a graphical session (the daily timer), which cannot tell X11 from Wayland
 */
export function windowClass(env: Record<string, string | undefined>): string | undefined {
  if (env.XDG_SESSION_TYPE === "wayland" || env.WAYLAND_DISPLAY) return WAYLAND_APP_ID;
  if (env.XDG_SESSION_TYPE === "x11" || env.DISPLAY) return WINDOW_CLASS;
  return undefined;
}

/** The entry with its StartupWMClass set to `windowClass`, added after the Desktop Entry group's lines */
export function withWindowClass(entry: string, windowClassName: string): string {
  const lines = entry.split("\n");
  const line = `StartupWMClass=${windowClassName}`;
  const at = lines.findIndex((text) => text.startsWith("StartupWMClass="));
  if (at >= 0) return lines.map((text, i) => (i === at ? line : text)).join("\n");
  // The first group is Desktop Entry; its keys end where the next group or the end begins
  const next = lines.findIndex((text, i) => i > 0 && text.startsWith("["));
  const end = next < 0 ? lines.length : next;
  const last = lines.slice(0, end).findLastIndex((text) => text.trim() !== "");
  return [...lines.slice(0, last + 1), line, ...lines.slice(last + 1)].join("\n");
}

const appArgs = (url: string, profile: string) => [
  `--app=${url}`,
  `--user-data-dir=${profile}`,
  `--class=${WINDOW_CLASS}`,
  "--no-first-run",
  "--no-default-browser-check",
  "--window-size=1280,860",
];

export type WindowDeps = {
  exists?: (path: string) => boolean;
  /** The installed Flatpak apps */
  flatpaks?: () => string[];
};

/**
 * Where an installed browser keeps the window's profile: the data folder, but for the snap its own folder, as
 * the snap's home interface leaves out hidden folders such as ~/.local (snapcraft.io, "The home interface")
 */
const installedProfile = (browser: string, dirs: { data: string; home: string }) =>
  browser === SNAP_CHROMIUM
    ? join(dirs.home, "snap", "chromium", "common", "imageladen-window")
    : join(dirs.data, "window");

/** The command for the window, or undefined when there is no Chromium browser */
export function windowCommand(
  url: string,
  dirs: { data: string; home: string },
  deps: WindowDeps = {},
): [string, string[]] | undefined {
  const { exists = existsSync, flatpaks = installedFlatpaks } = deps;
  const installed = BROWSERS.find(exists);
  if (installed) return [installed, appArgs(url, installedProfile(installed, dirs))];
  // Asked once: `flatpak list` takes a moment
  const available = flatpaks();
  const flatpak = FLATPAKS.find((id) => available.includes(id));
  if (!flatpak) return undefined;
  // In a Flatpak only its own data folder is writable: the profile goes there
  const profile = join(dirs.home, ".var", "app", flatpak, "data", "imageladen-window");
  return ["flatpak", ["run", flatpak, ...appArgs(url, profile)]];
}

function installedFlatpaks(): string[] {
  const result = spawnSync("flatpak", ["list", "--app", "--columns=application"], { encoding: "utf8" });
  return result.status === 0 ? result.stdout.split("\n").map((line) => line.trim()) : [];
}

/** Starts a program detached from the service, which ends when the interface closes; false when it cannot start */
export type Launcher = (command: string, args: string[]) => boolean;

export const launch: Launcher = (command, args) => {
  try {
    const child = spawn(command, args, { detached: true, stdio: "ignore" });
    // A program that is missing is reported as an event; without a listener it would end the service
    child.on("error", () => {});
    child.unref();
    return true;
  } catch {
    return false;
  }
};

export type OpenedAs = "window" | "tab" | "none";

export type OpenWindowOptions = WindowDeps & {
  ownWindow: boolean;
  dirs: { data: string; home: string };
  launcher?: Launcher;
  /** Opens a tab of the default browser (xdg-open); false when there is no way to */
  openTab: (url: string) => boolean;
};

/** Opens the interface: as a window when wanted and possible, else as a tab of the default browser */
export function openWindow(url: string, options: OpenWindowOptions): OpenedAs {
  const { ownWindow, dirs, launcher = launch, openTab, ...deps } = options;
  const command = ownWindow ? windowCommand(url, dirs, deps) : undefined;
  if (command && launcher(...command)) return "window";
  return openTab(url) ? "tab" : "none";
}
