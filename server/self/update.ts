import { spawn } from "node:child_process";
import { pendingUpdate } from "../../shared/installed.ts";
import { SELF, type SelfStatus, selfTag } from "../../shared/self.ts";
import type { Context } from "../context.ts";
import { type Failure, fail } from "../installer/index.ts";
import { getInstalled } from "../registry/index.ts";
import { checkUpdates } from "../updater/index.ts";

/**
 * Imageladen keeping itself up to date (PLAN.md, "Self-update"): it is an installed app like the others, so the
 * update itself is the usual one; this adds what only it needs. It looks for a new release when its interface
 * opens, and a new version runs after a restart, which starts the installed AppImage and ends this process.
 */

/** How long a check of its own releases counts as fresh: opening the interface often costs no requests */
export const SELF_CHECK_MAX_AGE_MS = 6 * 60 * 60 * 1000;

/** The running version, the installed one and a newer release, after a check that is not older than six hours */
export async function selfStatus(ctx: Context, running: string): Promise<SelfStatus> {
  if (!getInstalled(ctx.db, SELF.id)) return { running: selfTag(running), installed: null, update: null };
  // A failed check (no network, rate limit) keeps what the last one found
  await checkUpdates(ctx, { ids: [SELF.id], maxAgeMs: SELF_CHECK_MAX_AGE_MS }).catch(() => []);
  const app = getInstalled(ctx.db, SELF.id);
  return {
    running: selfTag(running),
    installed: app?.activeVersion ?? null,
    update: (app && pendingUpdate(app)) ?? null,
  };
}

/** Starts a program apart from this one, so it keeps running when this process ends; false when it cannot */
export type Launch = (file: string, args: string[], env: Record<string, string | undefined>) => boolean;

export const launchDetached: Launch = (file, args, env) => {
  try {
    const child = spawn(file, args, { detached: true, stdio: "ignore", env });
    child.on("error", () => {});
    child.unref();
    return true;
  } catch {
    return false;
  }
};

/** Variables the AppImage runtime sets for this process; the started AppImage sets its own */
const RUNTIME_VARIABLES = ["APPIMAGE", "APPDIR", "ARGV0", "OWD"];

/**
 * Starts the installed version's interface (`open`) and ends this process shortly after, so the answer still
 * reaches the page. The new process takes the usual port once this one has let it go, else another one.
 */
export function restartSelf(ctx: Context, launch: Launch, exit: () => void): { ok: true } | Failure {
  const app = getInstalled(ctx.db, SELF.id);
  const file = app?.versions.find((version) => version.version === app.activeVersion)?.file;
  if (!file) return fail("not_installed", { app: SELF.id });
  const env = Object.fromEntries(
    Object.entries(ctx.env).filter(([name]) => !RUNTIME_VARIABLES.includes(name)),
  );
  if (!launch(file, ["open"], env)) return fail("open_failed", { app: SELF.id });
  exit();
  return { ok: true };
}
