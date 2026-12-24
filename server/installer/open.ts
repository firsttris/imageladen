import { spawn } from "node:child_process";
import { closeSync, mkdirSync, openSync, readFileSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";

/**
 * Starts an installed app detached from the service (PLAN.md, "Starting apps"), so it keeps running when the
 * service ends. Imageladen's own settings stay out of its environment. The first seconds are watched: an
 * AppImage that ends at once because libfuse2 is missing is reported as `fuse_missing`, and can be started
 * again with `--appimage-extract-and-run`, which needs no FUSE (PLAN.md, "Error cases").
 */

export type OpenResult = { ok: true } | { ok: false; code: "fuse_missing" | "open_failed" };

export type OpenOptions = {
  env?: Record<string, string | undefined>;
  /** Where the app's output goes; read once the watch ends */
  log: string;
  extractAndRun?: boolean;
  watchMs?: number;
};

/** What the AppImage runtime prints when it cannot mount itself without libfuse2 */
export const FUSE_MISSING = /libfuse\.so\.2|AppImages require FUSE|fuse: device not found|fusermount/i;

export function openApp(file: string, options: OpenOptions): Promise<OpenResult> {
  const { env = process.env, log, extractAndRun = false, watchMs = 2000 } = options;
  const clean = Object.fromEntries(Object.entries(env).filter(([key]) => !key.startsWith("IMAGELADEN_")));
  mkdirSync(dirname(log), { recursive: true });
  // Emptied for this start, then only appended to, so a log cut short while the app runs goes on at its new end
  writeFileSync(log, "");
  const out = openSync(log, "a");
  return new Promise((resolve) => {
    const finish = (result: OpenResult) => {
      clearTimeout(timer);
      resolve(result);
    };
    const child = (() => {
      try {
        return spawn(file, extractAndRun ? ["--appimage-extract-and-run"] : [], {
          detached: true,
          stdio: ["ignore", out, out],
          env: clean,
        });
      } catch {
        return undefined;
      } finally {
        closeSync(out);
      }
    })();
    // let: cleared by finish, which the listeners below may call before the timer is set otherwise
    let timer: ReturnType<typeof setTimeout> | undefined;
    if (!child) return resolve({ ok: false, code: "open_failed" });
    // A missing or broken file is reported as an event; without a listener it would end the service
    child.on("error", () => finish({ ok: false, code: "open_failed" }));
    child.on("exit", (code) => {
      if (code === 0) return finish({ ok: true });
      const output = readFileSync(log, "utf8");
      finish({ ok: false, code: FUSE_MISSING.test(output) ? "fuse_missing" : "open_failed" });
    });
    timer = setTimeout(() => {
      child.removeAllListeners("exit");
      child.unref();
      finish({ ok: true });
    }, watchMs);
  });
}
