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
