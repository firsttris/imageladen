import { join } from "node:path";
import { eq } from "drizzle-orm";
import { z } from "zod";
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
  return parseJson(value);
}

function parseJson(value: string | undefined): unknown {
  try {
    return value === undefined ? undefined : JSON.parse(value);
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

/**
 * What the service remembers for a while, as names with the time they were noted: no settings of the user's, so
 * they are not among `keys`
 */
const notesSchema = z.record(z.string(), z.number());
const DAY_MS = 24 * 60 * 60 * 1000;

function notes(db: Db, key: string, maxAgeMs: number, now: number): Record<string, number> {
  const value = db.select().from(settings).where(eq(settings.key, key)).get()?.value;
  const parsed = notesSchema.safeParse(parseJson(value));
  const kept = Object.entries(parsed.success ? parsed.data : {}).filter(
    ([, at]) => at <= now && now - at < maxAgeMs,
  );
  return Object.fromEntries(kept);
}

function writeNotes(db: Db, key: string, kept: Record<string, number>): void {
  const value = JSON.stringify(kept);
  db.insert(settings)
    .values({ key, value })
    .onConflictDoUpdate({ target: settings.key, set: { value } })
    .run();
}

/** The notifications of the last hours; shorter than a day, so the next day's run reminds again */
const TOLD = "told";

/** Whether a notification with this content was sent within the last hours; notes it as sent */
export function alreadyTold(db: Db, content: string, now = Date.now()): boolean {
  const kept = notes(db, TOLD, DAY_MS / 2, now);
  if (content in kept) return true;
  writeNotes(db, TOLD, { ...kept, [content]: now });
  return false;
}

/** The tokens GitHub refused, by their digests; after a day each is tried once more */
const REFUSED = "refusedTokens";
const digestOf = (token: string) => new Bun.CryptoHasher("sha256").update(token).digest("hex");

export const isRefused = (db: Db, token: string, now = Date.now()): boolean =>
  digestOf(token) in notes(db, REFUSED, DAY_MS, now);

export function setRefused(db: Db, token: string, refused: boolean, now = Date.now()): void {
  const { [digestOf(token)]: known, ...others } = notes(db, REFUSED, DAY_MS, now);
  if (refused) writeNotes(db, REFUSED, { ...others, [digestOf(token)]: now });
  else if (known !== undefined) writeNotes(db, REFUSED, others);
}
