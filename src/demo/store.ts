import {
  type InstalledApp,
  type InstalledVersion,
  installedAppSchema,
  type UpdateMode,
} from "../../shared/installed.ts";
import { type StoredSettings, storedSettingsSchema } from "../../shared/settings.ts";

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
    language: "system",
    theme: "system",
  },
});

const KEY = "imageladen.demo";

export type Store = { read: () => DemoState; write: (change: (state: DemoState) => DemoState) => DemoState };

const asRecord = (value: unknown): Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};

/**
 * What was stored, checked: storage written by an older demo or edited by hand keeps every app and setting that
 * still fits, and the defaults stand in for the rest, so the API answers in the service's shape
 */
export function parseState(text: string | null): DemoState {
  const fallback = initial();
  const stored = (() => {
    try {
      return asRecord(JSON.parse(text ?? "{}"));
    } catch {
      return {};
    }
  })();
  const apps = Array.isArray(stored.installed) ? stored.installed : [];
  const settings = asRecord(stored.settings);
  const shape = storedSettingsSchema.shape;
  const valid = (Object.keys(fallback.settings) as (keyof DemoState["settings"])[]).filter(
    (key) => shape[key].safeParse(settings[key]).success,
  );
  return {
    installed: apps.flatMap((app) => installedAppSchema.safeParse(app).data ?? []),
    settings: { ...fallback.settings, ...Object.fromEntries(valid.map((key) => [key, settings[key]])) },
  };
}

export function createStore(storage: Pick<Storage, "getItem" | "setItem">): Store {
  const read = (): DemoState => parseState(storage.getItem(KEY));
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
    sandbox: false,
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
