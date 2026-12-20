import { and, eq } from "drizzle-orm";
import type { InstalledApp, InstalledVersion } from "../../shared/installed.ts";
import type { Db } from "../db/client.ts";
import { installedApps, installedVersions } from "../db/schema.ts";

/** The installed apps (PLAN.md, module `registry`): what is on disk, from where, which version runs */

type AppRow = typeof installedApps.$inferSelect;
type VersionRow = typeof installedVersions.$inferSelect;

const iso = (time: number) => new Date(time).toISOString();

const toVersion = (row: VersionRow): InstalledVersion => ({
  version: row.version,
  file: row.file,
  asset: row.asset,
  size: row.size,
  digest: row.digest,
  pinned: row.pinned,
  installedAt: iso(row.installedAt),
});

const toApp = (row: AppRow, versions: VersionRow[]): InstalledApp => ({
  id: row.id,
  name: row.name,
  repo: row.repo,
  source: row.source === "github" ? "github" : "catalog",
  activeVersion: row.activeVersion,
  mode: row.mode === "notify" || row.mode === "manual" ? row.mode : "auto",
  desktopFile: row.desktopFile,
  iconFiles: parseList(row.iconFiles),
  installedAt: iso(row.installedAt),
  updatedAt: iso(row.updatedAt),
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
  source: "catalog" | "github";
  desktopFile: string;
  iconFiles: string[];
  version: Omit<InstalledVersion, "installedAt" | "pinned">;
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
    };
    tx.insert(installedApps)
      .values({ id: item.id, ...fields, installedAt: now })
      .onConflictDoUpdate({ target: installedApps.id, set: fields })
      .run();
    tx.delete(installedVersions)
      .where(and(eq(installedVersions.appId, item.id), eq(installedVersions.version, item.version.version)))
      .run();
    tx.insert(installedVersions)
      .values({ appId: item.id, ...item.version, installedAt: now })
      .run();
  });
  const app = getInstalled(db, item.id);
  if (!app) throw new Error(`registry: ${item.id} was not recorded`);
  return app;
}

export const removeRecord = (db: Db, id: string): void => {
  db.delete(installedApps).where(eq(installedApps.id, id)).run();
};
