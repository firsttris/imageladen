import { expect, it, vi } from "vitest";
import { createJobs } from "./jobs.ts";

it("holds the service from the start of a job to its end, also when it fails", async () => {
  const release = vi.fn();
  const hold = vi.fn(() => release);
  const jobs = createJobs(hold);
  const running = Promise.withResolvers<void>();
  jobs.start("kapitaen", () => running.promise);
  expect(hold).toHaveBeenCalledOnce();
  expect(release).not.toHaveBeenCalled();
  running.reject(new Error("broken"));
  await vi.waitFor(() => expect(release).toHaveBeenCalledOnce());
  expect(jobs.current()).toEqual([{ phase: "error", app: "kapitaen", code: "internal" }]);
});

it("runs three of the queued jobs at a time, and says at once that a waiting one is cancelled", async () => {
  const jobs = createJobs();
  const ends = new Map<string, () => void>();
  const start = (app: string, options = { queued: true }) =>
    jobs.start(app, () => new Promise<void>((resolve) => ends.set(app, resolve)), options);
  for (const app of ["a", "b", "c", "d", "e"]) start(app);
  // One the user starts by itself does not wait behind them
  start("own", { queued: false });
  await vi.waitFor(() => expect([...ends.keys()].sort()).toEqual(["a", "b", "c", "own"]));
  expect(jobs.cancel("d")).toBe(true);
  expect(jobs.current().find((progress) => progress.app === "d")).toMatchObject({ code: "cancelled" });
  ends.get("a")?.();
  await vi.waitFor(() => expect(ends.has("e")).toBe(true));
  expect(ends.has("d")).toBe(false);
});
