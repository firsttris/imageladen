import type { Progress } from "../shared/installed.ts";

/**
 * Installs the service runs in the background (PLAN.md, `GET /api/events`): the last progress of each app, the
 * way to cancel it, and listeners for the Server-Sent Events. Finished jobs stay until the next start of the
 * same app, so a page opened later still sees how it ended.
 */
export type Jobs = {
  start: (
    app: string,
    run: (report: (progress: Progress) => void, signal: AbortSignal) => Promise<unknown>,
  ) => boolean;
  cancel: (app: string) => boolean;
  current: () => Progress[];
  subscribe: (listener: (progress: Progress) => void) => () => void;
};

const finished = (progress: Progress) => progress.phase === "done" || progress.phase === "error";

/** `hold` keeps the service alive until the function it returns is called (server/lifecycle.ts) */
export type Hold = () => () => void;

export function createJobs(hold: Hold = () => () => {}): Jobs {
  const state = new Map<string, { progress: Progress; controller: AbortController }>();
  const listeners = new Set<(progress: Progress) => void>();
  const report = (progress: Progress, controller: AbortController) => {
    state.set(progress.app, { progress, controller });
    for (const listener of listeners) listener(progress);
  };
  return {
    start: (app, run) => {
      const running = state.get(app);
      if (running && !finished(running.progress)) return false;
      const controller = new AbortController();
      report({ phase: "download", app, received: 0, total: null }, controller);
      const release = hold();
      run((progress) => report(progress, controller), controller.signal)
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
      return true;
    },
    current: () => [...state.values()].map((job) => job.progress),
    subscribe: (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
}
