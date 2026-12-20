import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createIdleTimer } from "./lifecycle.ts";

describe("createIdleTimer", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it("fires after the timeout without activity", () => {
    const onIdle = vi.fn();
    createIdleTimer(1000, onIdle);
    vi.advanceTimersByTime(999);
    expect(onIdle).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(onIdle).toHaveBeenCalledOnce();
  });

  it("starts over on activity", () => {
    const onIdle = vi.fn();
    const timer = createIdleTimer(1000, onIdle);
    vi.advanceTimersByTime(800);
    timer.touch();
    vi.advanceTimersByTime(800);
    expect(onIdle).not.toHaveBeenCalled();
  });

  it("never fires while something holds it", () => {
    const onIdle = vi.fn();
    const timer = createIdleTimer(1000, onIdle);
    const release = timer.hold();
    vi.advanceTimersByTime(5000);
    expect(onIdle).not.toHaveBeenCalled();
    release();
    vi.advanceTimersByTime(1000);
    expect(onIdle).toHaveBeenCalledOnce();
  });

  it("keeps holding when an earlier hold was released twice", () => {
    const onIdle = vi.fn();
    const timer = createIdleTimer(1000, onIdle);
    const release = timer.hold();
    release();
    release();
    timer.hold();
    vi.advanceTimersByTime(5000);
    expect(onIdle).not.toHaveBeenCalled();
  });
});
