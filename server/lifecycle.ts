/**
 * The service exits after a while without an open interface and without a running download
 * (PLAN.md, "Architecture", Lifecycle). Every API request and every open event stream counts as activity;
 * `hold` keeps the service alive while something runs (a download, an open stream).
 */
export type IdleTimer = { touch: () => void; hold: () => () => void; stop: () => void };

export function createIdleTimer(timeoutMs: number, onIdle: () => void): IdleTimer {
  const state = { holds: 0, timer: undefined as ReturnType<typeof setTimeout> | undefined };
  const arm = () => {
    clearTimeout(state.timer);
    state.timer = state.holds > 0 ? undefined : setTimeout(onIdle, timeoutMs);
  };
  arm();
  return {
    touch: arm,
    hold: () => {
      state.holds += 1;
      arm();
      // A release may run from more than one cleanup path; only the first one counts
      const released = { done: false };
      const release = () => {
        if (released.done) return;
        released.done = true;
        state.holds -= 1;
        arm();
      };
      return release;
    },
    stop: () => clearTimeout(state.timer),
  };
}

export const IDLE_TIMEOUT_MS = 10 * 60 * 1000;
