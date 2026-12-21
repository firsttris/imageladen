import type { Progress } from "../../shared/installed.ts";

/**
 * Installs in the demo: a download that takes a few seconds to watch, with the same events the service sends on
 * `/api/events`. `finish` records the app when the job is done.
 */

export type Listener = (progress: Progress) => void;

export type DemoJobs = {
  start: (app: string, size: number, finish: () => string) => boolean;
  cancel: (app: string) => boolean;
  current: () => Progress[];
  subscribe: (listener: Listener) => () => void;
};

const STEPS = 12;

export function createDemoJobs(tick = 200, schedule = setTimeout): DemoJobs {
  const running = new Map<string, { progress: Progress; timer?: ReturnType<typeof setTimeout> }>();
  const listeners = new Set<Listener>();
  const emit = (progress: Progress) => {
    for (const listener of listeners) listener(progress);
  };
  const report = (app: string, progress: Progress) => {
    const job = running.get(app);
    if (job) job.progress = progress;
    emit(progress);
  };
  const step = (app: string, size: number, finish: () => string, done: number) => {
    const job = running.get(app);
    if (!job) return;
    if (done < STEPS) {
      report(app, { phase: "download", app, received: Math.round((size * done) / STEPS), total: size });
      job.timer = schedule(() => step(app, size, finish, done + 1), tick);
      return;
    }
    report(app, { phase: "setup", app, step: "integrate" });
    job.timer = schedule(() => {
      running.delete(app);
      emit({ phase: "done", app, version: finish() });
    }, tick);
  };
  return {
    start: (app, size, finish) => {
      if (running.has(app)) return false;
      running.set(app, { progress: { phase: "download", app, received: 0, total: size } });
      step(app, size, finish, 0);
      return true;
    },
    cancel: (app) => {
      const job = running.get(app);
      if (!job) return false;
      clearTimeout(job.timer);
      running.delete(app);
      emit({ phase: "error", app, code: "cancelled" });
      return true;
    },
    current: () => [...running.values()].map((job) => job.progress),
    subscribe: (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
}
