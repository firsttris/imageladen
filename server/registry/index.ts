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
  assetChoice: row.assetChoice,
  sandbox: row.sandbox,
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
  /** The name the version recorded under the same tag gets: the build before of a rolling release (`buildName`) */
  keepAs?: string;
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
    if (item.keepAs) {
      tx.delete(installedVersions).where(versionOf(item.id, item.keepAs)).run();
      tx.update(installedVersions)
        .set({ version: item.keepAs })
        .where(versionOf(item.id, item.version.version))
        .run();
    }
    tx.delete(installedVersions).where(versionOf(item.id, item.version.version)).run();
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

/** Remembers the file chosen among several, as its variant, for the app's later updates */
export function setAssetChoice(db: Db, id: string, variant: string): InstalledApp {
  db.update(installedApps).set({ assetChoice: variant }).where(eq(installedApps.id, id)).run();
  return mustGet(db, id);
}

export function setMode(db: Db, id: string, mode: UpdateMode): InstalledApp {
  db.update(installedApps).set({ mode }).where(eq(installedApps.id, id)).run();
  return mustGet(db, id);
}

export function setSandboxed(db: Db, id: string, sandbox: boolean): InstalledApp {
  db.update(installedApps).set({ sandbox }).where(eq(installedApps.id, id)).run();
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

/** The installed app and version whose file has this digest (`sha256:<hex>`) and passes `keep`, if any */
export function findByDigest(
  db: Db,
  digest: string,
  keep: (version: InstalledVersion) => boolean = () => true,
): { app: InstalledApp; version: string } | undefined {
  const wanted = digest.toLowerCase();
  for (const app of listInstalled(db)) {
    const version = app.versions.find((item) => item.digest?.toLowerCase() === wanted && keep(item));
    if (version) return { app, version: version.version };
  }
  return undefined;
}

export type Attach = {
  /** The id the app has */
  from: string;
  /** The id it gets (the same, or the catalog id) */
  id: string;
  name: string;
  repo: string;
  source: InstalledApp["source"];
  /** The version whose file was recognised, renamed to the release's tag */
  version: string;
  tag: string;
};

/**
 * Puts an app adopted without a repository under the repository its file was recognised in (PLAN.md,
 * "Recognising an AppImage by its digest"): repository, source, name, the recognised version renamed to its tag,
 * and the id changed when it becomes a catalog app. The last update check was about no repository at all.
 */
export function attachRepo(db: Db, change: Attach, now = Date.now()): InstalledApp {
  db.transaction((tx) => {
    const row = tx.select().from(installedApps).where(eq(installedApps.id, change.from)).get();
    if (!row) return;
    if (change.id !== change.from) {
      tx.insert(installedApps)
        .values({ ...row, id: change.id })
        .run();
      tx.update(installedVersions)
        .set({ appId: change.id })
        .where(eq(installedVersions.appId, change.from))
        .run();
      tx.delete(installedApps).where(eq(installedApps.id, change.from)).run();
    }
    if (change.tag !== change.version)
      tx.update(installedVersions)
        .set({ version: change.tag })
        .where(versionOf(change.id, change.version))
        .run();
    tx.update(installedApps)
      .set({
        name: change.name,
        repo: change.repo,
        source: change.source,
        ...(row.activeVersion === change.version ? { activeVersion: change.tag } : {}),
        latestVersion: null,
        checkedAt: null,
        updatedAt: now,
      })
      .where(eq(installedApps.id, change.id))
      .run();
  });
  return mustGet(db, change.id);
}
