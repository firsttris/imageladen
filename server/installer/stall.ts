/** Without a byte for this long a connection is taken for dead: Wi-Fi that is gone does not say so */
export const STALL_MS = 30_000;

export type Stall = {
  /** For the request: aborted by the user's signal, or when nothing comes any more */
  signal: AbortSignal;
  /** Something came */
  alive: () => void;
  stop: () => void;
};

/** Ends a transfer that stands still, however long one that goes on may take */
export function watchStall(signal?: AbortSignal, ms = STALL_MS): Stall {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(new Error("no data arrives any more")), ms);
  return {
    signal: signal ? AbortSignal.any([signal, controller.signal]) : controller.signal,
    alive: () => void timer.refresh(),
    stop: () => clearTimeout(timer),
  };
}
