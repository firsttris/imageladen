import { spawn } from "node:child_process";

/**
 * Starts an installed app detached from the service (PLAN.md, "Starting apps"), so it keeps running when the
 * service ends. Imageladen's own settings stay out of its environment.
 */
export function openApp(file: string, env: Record<string, string | undefined> = process.env): void {
  const clean = Object.fromEntries(Object.entries(env).filter(([key]) => !key.startsWith("IMAGELADEN_")));
  spawn(file, [], { detached: true, stdio: "ignore", env: clean }).unref();
}
