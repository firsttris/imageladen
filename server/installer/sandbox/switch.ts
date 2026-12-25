import { join } from "node:path";
import type { InstalledApp } from "../../../shared/installed.ts";
import { SELF } from "../../../shared/self.ts";
import { getEntry } from "../../catalog/index.ts";
import type { Context } from "../../context.ts";
import { getInstalled, recordActivation, setSandboxed } from "../../registry/index.ts";
import { diskFull, type Failure, fail } from "../index.ts";
import { acquireLock } from "../lock.ts";
import { setUp } from "../set-up.ts";
import { sandboxWorks } from "./index.ts";

/** Restricts an app or lets it out again; it applies from the app's next start, from the menu as from here */
export async function setSandbox(ctx: Context, id: string, on: boolean): Promise<InstalledApp | Failure> {
  const app = getInstalled(ctx.db, id);
  const active = app?.versions.find((item) => item.version === app.activeVersion);
  if (!app || !active) return fail("not_installed", { app: id });
  // Imageladen manages files all over the home folder
  if (id === SELF.id || (on && !sandboxWorks(ctx.run))) return fail("sandbox_unavailable", { app: id });
  const lock = acquireLock(join(ctx.paths.data, "locks"), id);
  if (!lock) return fail("busy", { app: id });
  try {
    // Ended halfway, the record may say "not restricted" about an app that is, never the other way round
    if (!on) setSandboxed(ctx.db, id, false);
    const category = getEntry(ctx.db, id)?.category ?? "other";
    const target = { id, name: app.name, category, version: active.version, file: active.file, sandbox: on };
    return await setUp(
      ctx,
      target,
      () => {},
      ({ integration }) => {
        recordActivation(ctx.db, id, active.version, integration);
        return setSandboxed(ctx.db, id, on);
      },
    );
  } catch (error) {
    return diskFull(error);
  } finally {
    lock.release();
  }
}
