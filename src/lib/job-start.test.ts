import { describe, expect, it } from "vitest";
import type { Progress } from "../../shared/installed.ts";
import { awaitingJob, startedJob } from "./job-start.ts";

const done: Progress = { phase: "done", app: "kapitaen", version: "v1.1.0" };
const download: Progress = { phase: "download", app: "kapitaen", received: 0, total: null };

describe("awaitingJob", () => {
  it("waits from the click while the app's progress is still the one before it", () => {
    expect(awaitingJob({ before: undefined }, undefined)).toBe(true);
    expect(awaitingJob({ before: done }, done)).toBe(true);
  });

  it("ends with the job's first event, also after an earlier job of the same app", () => {
    expect(awaitingJob({ before: undefined }, download)).toBe(false);
    expect(awaitingJob({ before: done }, download)).toBe(false);
  });

  it("does not wait without a click", () => {
    expect(awaitingJob(undefined, undefined)).toBe(false);
    expect(awaitingJob(undefined, download)).toBe(false);
  });
});

describe("startedJob", () => {
  it("keeps waiting when the service started a job", () => {
    expect(startedJob({ ok: true, data: { version: "v1.2.0" } })).toBe(true);
  });

  it("ends the wait on an error, a failed request and an app that is up to date", () => {
    expect(startedJob({ ok: false, error: { code: "rate_limited" } })).toBe(false);
    expect(startedJob(undefined)).toBe(false);
    expect(startedJob({ ok: true, data: { version: null } })).toBe(false);
  });
});
