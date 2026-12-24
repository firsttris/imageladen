import type { ListedApp } from "../../shared/app-list.ts";
import type { InstalledApp } from "../../shared/installed.ts";
import { getEntry, lookupApp } from "../catalog/index.ts";
import type { Context } from "../context.ts";
import {
  type Failure,
  type InstallOptions,
  install,
  type Plan,
  planInstall,
  repoId,
} from "../installer/index.ts";
import { listInstalled, setMode, setPinned } from "../registry/index.ts";

export { appListOf } from "./list.ts";

/**
 * Installing the apps of a list from another computer (PLAN.md, "Taking the apps along"), for the service and the
 * command line: each is planned and installed like any other, then gets its update mode and its pin.
 */

const sameRepo = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();

/** How the app is named to the installer: by its catalog id while that is still this repository, else by the repository */
const refOf = (ctx: Context, app: ListedApp) => {
  const entry = getEntry(ctx.db, app.id);
  return entry && sameRepo(entry.repo, app.repo) ? app.id : app.repo;
};

/** The installed app a listed one already is; another catalog entry of the same repository is a build of its own */
export function presentApp(ctx: Context, app: ListedApp): InstalledApp | undefined {
  const id = lookupApp(ctx.db, refOf(ctx, app))?.entry?.id ?? repoId(ctx, app.repo);
  return listInstalled(ctx.db).find(
    // Adopted under an id of its own, it is the same app nevertheless
    (item) => sameRepo(item.repo, app.repo) && (item.id === id || !getEntry(ctx.db, item.id)),
  );
}

export const planListed = (ctx: Context, app: ListedApp): Promise<Plan | Failure> =>
  planInstall(ctx, refOf(ctx, app), { version: app.pinned, variant: app.variant });

export async function installListed(
  ctx: Context,
  app: ListedApp,
  plan: Plan,
  options: InstallOptions,
): Promise<InstalledApp | Failure> {
  const result = await install(ctx, plan, options);
  if ("ok" in result) return result;
  setMode(ctx.db, result.id, app.mode);
  return setPinned(ctx.db, result.id, app.pinned ? result.activeVersion : null);
}
