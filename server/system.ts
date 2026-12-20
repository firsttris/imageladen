import { spawnSync } from "node:child_process";

/**
 * Programs of the desktop Imageladen calls and does not depend on: systemctl for the timer, notify-send for
 * notifications. Passed in, so tests see what would run without running it.
 */
export type RunResult = { ok: boolean; missing: boolean; output: string };
export type Runner = (command: string, args: string[]) => RunResult;

export const runCommand: Runner = (command, args) => {
  const result = spawnSync(command, args, { encoding: "utf8", timeout: 15_000 });
  const missing = (result.error as NodeJS.ErrnoException | undefined)?.code === "ENOENT";
  return {
    ok: !result.error && result.status === 0,
    missing,
    output: `${result.stdout ?? ""}${result.stderr ?? ""}`,
  };
};
