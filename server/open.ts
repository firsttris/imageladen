import { resolve } from "node:path";
import { versionInfo } from "../shared/version.ts";
import type { StaticFiles } from "./api/static.ts";
import type { Io } from "./cli/output.ts";
import type { Context } from "./context.ts";
import { askRunning } from "./running.ts";
import { ownImage, type SelfSetUp, setUpSelf } from "./self/index.ts";
import { DEFAULT_PORT, serve } from "./serve.ts";
import { readSettings } from "./settings/index.ts";
import { launch, type OpenedAs, openWindow } from "./window.ts";

/**
 * `laden open [file]`, and what the AppImage does when started without a command (from the start menu, by a
 * double click): set itself up on the first start, start the service unless it runs already, and open the
 * interface, in its own window or a browser tab (server/window.ts).
 * A file is an AppImage opened with Imageladen; the interface offers to adopt it.
 */

/** Where the interface opens: the start page, the installed apps, or those after a fresh update check */
export type Page = "start" | "installed" | "updates";

export type OpenOptions = {
  ctx: Context;
  io: Io;
  file?: string;
  page?: Page;
  files?: StaticFiles;
  /** The AppImage this program runs from; set up on the first start */
  image?: string;
};

const setUpText = (result: SelfSetUp) => {
  if ("ok" in result) return `could not set Imageladen up: ${result.code}`;
  if (result.state === "managed") return undefined;
  const timer =
    result.timer === undefined || (result.timer.ok && result.timer.running)
      ? ""
      : result.timer.ok
        ? " The daily update check starts with the next login."
        : " The daily update check could not be set up; see the settings.";
  return `Imageladen ${result.app.activeVersion} is set up: start menu entry and the command laden.${timer}`;
};

/**
 * The address the interface opens: always `/`, so the window keeps one name under Wayland (server/window.ts);
 * `open` names the page Discover sends it on to. A file opens the installed apps with the adopt dialog.
 */
export function startUrl(base: URL, page: Page, file?: string): URL {
  const url = new URL(base);
  url.pathname = "/";
  const open = file ? "adopt" : page === "start" ? undefined : page;
  if (open) url.searchParams.set("open", open);
  return url;
}

const openedText: Record<OpenedAs, (url: string) => string> = {
  window: (url) => `Imageladen is running at ${url}`,
  tab: (url) => `Imageladen is running at ${url}`,
  none: (url) => `Open ${url} in your browser`,
};

export async function openInterface(options: OpenOptions) {
  const { ctx, io, file, files, page = "start", image = ownImage(ctx.env) } = options;
  if (image) {
    const text = setUpText(await setUpSelf(ctx, image, versionInfo.version));
    if (text) io.err(text);
  }
  const offered = file ? resolve(file) : undefined;
  const base =
    (await askRunning(ctx, offered)) ??
    serve({
      port: DEFAULT_PORT,
      anyPortIfTaken: true,
      exitWhenIdle: true,
      withStartCode: true,
      files,
      ctx,
      offered: offered ? [offered] : [],
    });
  const url = startUrl(base, page, file);
  const opened = openWindow(url.href, {
    ownWindow: readSettings(ctx.db, ctx.paths.home).ownWindow,
    dirs: { data: ctx.paths.data, home: ctx.paths.home },
    // Not waited for: xdg-open may stay until the browser it started ends
    openTab: (address) => Bun.which("xdg-open") !== null && launch("xdg-open", [address]),
  });
  io.err(openedText[opened](url.href));
  return url;
}
