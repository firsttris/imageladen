import { join } from "node:path";
import { eq } from "drizzle-orm";
import { type StoredSettings, storedSettingsSchema } from "../../shared/settings.ts";
import type { Db } from "../db/client.ts";
import { settings } from "../db/schema.ts";

/**
 * The settings in the `settings` table, one JSON value per key. A stored value that no longer fits its schema
 * falls back to the default, so a damaged row never stops the service.
 */

export const defaultSettings = (home: string): StoredSettings => ({
  githubToken: null,
  defaultMode: "auto",
  // ~/AppImages is where Gear Lever keeps them (its default folder)
  scanFolders: [join(home, "AppImages"), join(home, "Downloads")],
  installFolder: join(home, "Applications"),
  notifications: true,
  ownWindow: true,
  language: "system",
  theme: "system",
});

const keys = Object.keys(storedSettingsSchema.shape) as (keyof StoredSettings)[];

function stored(db: Db, key: keyof StoredSettings): unknown {
  const value = db.select().from(settings).where(eq(settings.key, key)).get()?.value;
  if (value === undefined) return undefined;
  try {
    return JSON.parse(value);
  } catch {
    return undefined;
  }
}

export function readSettings(db: Db, home: string): StoredSettings {
  const defaults = defaultSettings(home);
  const entries = keys.map((key) => {
    const parsed = storedSettingsSchema.shape[key].safeParse(stored(db, key));
    return [key, parsed.success ? parsed.data : defaults[key]];
  });
  return Object.fromEntries(entries) as StoredSettings;
}

/** Stores the given settings; `null` for the token removes it */
export function writeSettings(db: Db, patch: Partial<StoredSettings>): void {
  db.transaction((tx) => {
    for (const key of keys) {
      if (!(key in patch)) continue;
      const value = JSON.stringify(patch[key]);
      tx.insert(settings)
        .values({ key, value })
        .onConflictDoUpdate({ target: settings.key, set: { value } })
        .run();
    }
  });
}

/** The token alone, for the github module: a string, or undefined */
export const storedToken = (db: Db): string | undefined => {
  const parsed = storedSettingsSchema.shape.githubToken.safeParse(stored(db, "githubToken"));
  return parsed.success ? (parsed.data ?? undefined) : undefined;
};
