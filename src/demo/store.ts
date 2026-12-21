import type { InstalledApp, InstalledVersion, UpdateMode } from "../../shared/installed.ts";
import type { StoredSettings } from "../../shared/settings.ts";

/**
 * What the demo remembers between visits, in the browser's storage: the apps "installed" in it and the settings.
 * Nothing here touches the visitor's computer; a download is the only thing that leaves the page.
 */

export const DEMO_HOME = "/home/demo";

export type DemoState = { installed: InstalledApp[]; settings: Omit<StoredSettings, "githubToken"> };

const initial = (): DemoState => ({
  installed: [],
  settings: {
    defaultMode: "auto",
    scanFolders: [`${DEMO_HOME}/AppImages`, `${DEMO_HOME}/Downloads`],
    installFolder: `${DEMO_HOME}/Applications`,
    notifications: true,
    ownWindow: true,
  },
});

const KEY = "imageladen.demo";

export type Store = { read: () => DemoState; write: (change: (state: DemoState) => DemoState) => DemoState };

export function createStore(storage: Pick<Storage, "getItem" | "setItem">): Store {
  const read = (): DemoState => {
    try {
      return { ...initial(), ...JSON.parse(storage.getItem(KEY) ?? "{}") };
    } catch {
      return initial();
    }
  };
  return {
    read,
    write: (change) => {
      const next = change(read());
      storage.setItem(KEY, JSON.stringify(next));
      return next;
    },
  };
}

/** An app as the service records it after an install, under the demo's made-up home folder */
export function installedApp(
  entry: { id: string; name: string; repo: string; source: InstalledApp["source"] },
  version: { tag: string; asset: string; size: number; digest: string | null },
  mode: UpdateMode,
  now: string,
): InstalledApp {
  return {
    ...entry,
    activeVersion: version.tag,
    mode,
    desktopFile: `${DEMO_HOME}/.local/share/applications/imageladen-${entry.id}.desktop`,
    iconFiles: [],
    installedAt: now,
    updatedAt: now,
    latestVersion: version.tag,
    checkedAt: now,
    assetChoice: null,
    versions: [versionOf(entry.id, version, now)],
  };
}

export const versionOf = (
  id: string,
  version: { tag: string; asset: string; size: number; digest: string | null },
  now: string,
): InstalledVersion => ({
  version: version.tag,
  file: `${DEMO_HOME}/Applications/${id}/${version.tag}.AppImage`,
  asset: version.asset,
  size: version.size,
  digest: version.digest ?? "",
  pinned: false,
  installedAt: now,
  activatedAt: now,
});

/** Activates a version (adding it when new) and pins or unpins it, as switching does in the service */
export function activate(
  app: InstalledApp,
  version: InstalledVersion,
  pin: boolean | undefined,
  now: string,
): InstalledApp {
  const others = app.versions.filter((item) => item.version !== version.version);
  const kept = others.map((item) => (pin ? { ...item, pinned: false } : item));
  const existing = app.versions.find((item) => item.version === version.version) ?? version;
  return {
    ...app,
    activeVersion: version.version,
    updatedAt: now,
    versions: [{ ...existing, activatedAt: now, pinned: pin ?? existing.pinned }, ...kept],
  };
}
