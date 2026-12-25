import type { Progress } from "../shared/installed.ts";
import { createGate } from "../shared/pool.ts";

/**
 * Installs the service runs in the background (PLAN.md, `GET /api/events`): the last progress of each app, the
 * way to cancel it, and listeners for the Server-Sent Events. Finished jobs stay until the next start of the
 * same app, so a page opened later still sees how it ended.
 */
export type Jobs = {
  start: (
    app: string,
    run: (report: (progress: Progress) => void, signal: AbortSignal) => Promise<unknown>,
    /** One of many started at once (update all, an imported list): waits until fewer than three of them run */
    options?: { queued?: boolean },
  ) => boolean;
  cancel: (app: string) => boolean;
  current: () => Progress[];
  subscribe: (listener: (progress: Progress) => void) => () => void;
};

const finished = (progress: Progress) => progress.phase === "done" || progress.phase === "error";

/** `hold` keeps the service alive until the function it returns is called (server/lifecycle.ts) */
export type Hold = () => () => void;

/** Many downloads at once would share the connection until each looked stuck */
const QUEUED_AT_ONCE = 3;

export function createJobs(hold: Hold = () => () => {}): Jobs {
  const state = new Map<string, { progress: Progress; controller: AbortController }>();
  const waiting = new Set<AbortController>();
  const gate = createGate(QUEUED_AT_ONCE);
  const listeners = new Set<(progress: Progress) => void>();
  const report = (progress: Progress, controller: AbortController) => {
    state.set(progress.app, { progress, controller });
    for (const listener of listeners) listener(progress);
  };
  return {
    start: (app, run, { queued = false } = {}) => {
      const running = state.get(app);
      if (running && !finished(running.progress)) return false;
      const controller = new AbortController();
      report({ phase: "download", app, received: 0, total: null }, controller);
      const release = hold();
      const begin = async () => {
        waiting.delete(controller);
        // Cancelled while it waited, and said so then
        if (controller.signal.aborted) return;
        await run((progress) => report(progress, controller), controller.signal);
      };
      if (queued) waiting.add(controller);
      (queued ? gate(begin) : begin())
        .catch((error: Error) => {
          console.error(`install ${app}: ${error.message}`);
          report({ phase: "error", app, code: "internal" }, controller);
        })
        .finally(release);
      return true;
    },
    cancel: (app) => {
      const running = state.get(app);
      if (!running || finished(running.progress)) return false;
      running.controller.abort();
      if (waiting.has(running.controller))
        report({ phase: "error", app, code: "cancelled", params: { app } }, running.controller);
      return true;
    },
    current: () => [...state.values()].map((job) => job.progress),
    subscribe: (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
}
