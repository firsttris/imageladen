import { and, eq } from "drizzle-orm";
import type { InstalledApp, InstalledVersion, UpdateMode } from "../../shared/installed.ts";
import type { Db } from "../db/client.ts";
import { installedApps, installedVersions } from "../db/schema.ts";

/** The installed apps (PLAN.md, module `registry`): what is on disk, from where, which version runs */

type AppRow = typeof installedApps.$inferSelect;
type VersionRow = typeof installedVersions.$inferSelect;

const iso = (time: number) => new Date(time).toISOString();
const isoOrNull = (time: number | null) => (time ? iso(time) : null);

const toVersion = (row: VersionRow): InstalledVersion => ({
  version: row.version,
  file: row.file,
  asset: row.asset,
  size: row.size,
  digest: row.digest,
  pinned: row.pinned,
  installedAt: iso(row.installedAt),
  activatedAt: isoOrNull(row.activatedAt),
});

const toApp = (row: AppRow, versions: VersionRow[]): InstalledApp => ({
  id: row.id,
  name: row.name,
  repo: row.repo,
  source: row.source === "github" || row.source === "local" ? row.source : "catalog",
  activeVersion: row.activeVersion,
  mode: row.mode === "notify" || row.mode === "manual" ? row.mode : "auto",
  desktopFile: row.desktopFile,
  iconFiles: parseList(row.iconFiles),
  installedAt: iso(row.installedAt),
  updatedAt: iso(row.updatedAt),
  latestVersion: row.latestVersion,
  checkedAt: isoOrNull(row.checkedAt),
  versions: versions.sort((a, b) => b.installedAt - a.installedAt).map(toVersion),
});

const parseList = (json: string): string[] => {
  try {
    const value = JSON.parse(json);
    return Array.isArray(value) ? value.filter((item) => typeof item === "string") : [];
  } catch {
    return [];
  }
};

export function listInstalled(db: Db): InstalledApp[] {
  const versions = db.select().from(installedVersions).all();
  return db
    .select()
    .from(installedApps)
    .orderBy(installedApps.name)
    .all()
    .map((row) =>
      toApp(
        row,
        versions.filter((version) => version.appId === row.id),
      ),
    );
}

export function getInstalled(db: Db, id: string): InstalledApp | undefined {
  const row = db.select().from(installedApps).where(eq(installedApps.id, id)).get();
  if (!row) return undefined;
  return toApp(row, db.select().from(installedVersions).where(eq(installedVersions.appId, id)).all());
}

export type Installed = {
  id: string;
  name: string;
  repo: string;
  source: InstalledApp["source"];
  desktopFile: string;
  iconFiles: string[];
  /** The newest release of the list it was installed from, stored as an update check */
  latest?: string;
  version: Omit<InstalledVersion, "installedAt" | "activatedAt" | "pinned">;
  /** The mode of an app installed for the first time (the setting `defaultMode`); an installed app keeps its own */
  mode?: UpdateMode;
};

/** Records a finished install: the app, if new, and the version, which becomes the active one */
export function recordInstall(db: Db, item: Installed, now = Date.now()): InstalledApp {
  db.transaction((tx) => {
    const fields = {
      name: item.name,
      repo: item.repo,
      source: item.source,
      activeVersion: item.version.version,
      desktopFile: item.desktopFile,
      iconFiles: JSON.stringify(item.iconFiles),
      updatedAt: now,
      // A check from before is about another active version: a newer one may now be older
      ...(item.latest !== undefined ? { latestVersion: item.latest, checkedAt: now } : {}),
    };
    tx.insert(installedApps)
      .values({ id: item.id, ...fields, installedAt: now, ...(item.mode ? { mode: item.mode } : {}) })
      .onConflictDoUpdate({ target: installedApps.id, set: fields })
      .run();
    tx.delete(installedVersions)
      .where(and(eq(installedVersions.appId, item.id), eq(installedVersions.version, item.version.version)))
      .run();
    tx.insert(installedVersions)
      .values({ appId: item.id, ...item.version, installedAt: now, activatedAt: now })
      .run();
  });
  return mustGet(db, item.id);
}

const mustGet = (db: Db, id: string): InstalledApp => {
  const app = getInstalled(db, id);
  if (!app) throw new Error(`registry: ${id} is not recorded`);
  return app;
};

const versionOf = (id: string, version: string) =>
  and(eq(installedVersions.appId, id), eq(installedVersions.version, version));

/** Makes a version that is on disk the active one, with the entry and icons written for it */
export function recordActivation(
  db: Db,
  id: string,
  version: string,
  integration: { desktopFile: string; iconFiles: string[] },
  now = Date.now(),
): InstalledApp {
  db.transaction((tx) => {
    tx.update(installedApps)
      .set({
        activeVersion: version,
        desktopFile: integration.desktopFile,
        iconFiles: JSON.stringify(integration.iconFiles),
        updatedAt: now,
      })
      .where(eq(installedApps.id, id))
      .run();
    tx.update(installedVersions).set({ activatedAt: now }).where(versionOf(id, version)).run();
  });
  return mustGet(db, id);
}

/** Pins one version of an app, or none: an app holds at most one pin */
export function setPinned(db: Db, id: string, version: string | null): InstalledApp {
  db.transaction((tx) => {
    tx.update(installedVersions).set({ pinned: false }).where(eq(installedVersions.appId, id)).run();
    if (version !== null)
      tx.update(installedVersions).set({ pinned: true }).where(versionOf(id, version)).run();
  });
  return mustGet(db, id);
}

export function setMode(db: Db, id: string, mode: UpdateMode): InstalledApp {
  db.update(installedApps).set({ mode }).where(eq(installedApps.id, id)).run();
  return mustGet(db, id);
}

/** Stores what the update check found */
export function recordCheck(db: Db, id: string, latest: string | null, now = Date.now()): void {
  db.update(installedApps)
    .set({ latestVersion: latest, checkedAt: now })
    .where(eq(installedApps.id, id))
    .run();
}

export const deleteVersion = (db: Db, id: string, version: string): void => {
  db.delete(installedVersions).where(versionOf(id, version)).run();
};

export const removeRecord = (db: Db, id: string): void => {
  db.delete(installedApps).where(eq(installedApps.id, id)).run();
};
