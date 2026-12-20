import { resolve } from "node:path";
import { versionInfo } from "../shared/version.ts";
import type { StaticFiles } from "./api/static.ts";
import type { Io } from "./cli/output.ts";
import type { Context } from "./context.ts";
import { ownImage, type SelfSetUp, setUpSelf } from "./self/index.ts";
import { DEFAULT_PORT, serve } from "./serve.ts";

/**
 * `laden open [file]`, and what the AppImage does when started without a command (from the start menu, by a
 * double click): set itself up on the first start, start the service and open the interface in the browser.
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

/** The address the browser opens; a file opens the installed apps with the adopt dialog */
export function startUrl(base: URL, page: Page, file?: string): URL {
  const url = new URL(base);
  if (page !== "start" || file) url.pathname = "/installed";
  if (file) url.searchParams.set("adopt", "1");
  else if (page === "updates") url.searchParams.set("check", "1");
  return url;
}

export async function openInterface(options: OpenOptions) {
  const { ctx, io, file, files, page = "start", image = ownImage(ctx.env) } = options;
  if (image) {
    const text = setUpText(await setUpSelf(ctx, image, versionInfo.version));
    if (text) io.err(text);
  }
  const base = serve({
    port: DEFAULT_PORT,
    anyPortIfTaken: true,
    exitWhenIdle: true,
    files,
    ctx,
    offered: file ? [resolve(file)] : [],
  });
  const url = startUrl(base, page, file);
  const browser = ctx.run("xdg-open", [url.href]);
  io.err(browser.ok ? `Imageladen is running at ${url.href}` : `Open ${url.href} in your browser`);
  return url;
}
