import { useState } from "react";
import type { Progress } from "../../shared/installed.ts";
import type { Answer } from "./api.ts";

/** The app's last progress when the button was clicked */
type Mark = { before: Progress | undefined };

/**
 * Whether a click still waits for its job's first event. Install, update and a switch that downloads first look
 * up the release on GitHub and only then start the job, and its first event comes over Server-Sent Events a
 * moment after the answer; until the app's progress changes the click has shown nothing of its own.
 */
export const awaitingJob = (mark: Mark | undefined, progress: Progress | undefined): boolean =>
  mark !== undefined && mark.before === progress;

/** Whether an answer started a job: an error does not, nor an update that found the app up to date */
export const startedJob = (answer: Answer<{ version: string | null }> | undefined): boolean =>
  answer?.ok === true && answer.data.version !== null;

/**
 * The time from the click to the job's first event, for the button and the status line: `begin` on the click,
 * `settle` with the API's answer (it ends the wait when no job started), `waiting` until the job reports.
 */
export function useJobStart(progress: Progress | undefined) {
  const [mark, setMark] = useState<Mark>();
  return {
    waiting: awaitingJob(mark, progress),
    begin: () => setMark({ before: progress }),
    settle: (answer: Answer<{ version: string | null }> | undefined) => {
      if (!startedJob(answer)) setMark(undefined);
    },
  };
}
