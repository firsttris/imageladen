import { z } from "zod";
import { updateModeSchema } from "./installed.ts";

export const languageSchema = z.enum(["system", "en", "de"]);
export const themeSchema = z.enum(["system", "light", "dark"]);

/** The settings (PLAN.md, "Part 4: Interface" 8): stored in the database, validated on the way in and out */
export const storedSettingsSchema = z.object({
  /** Only what fits into a header: a pasted ellipsis or space would make every request fail */
  githubToken: z
    .string()
    .regex(/^[\x21-\x7e]+$/)
    .nullable(),
  /** The update mode a newly installed app starts with */
  defaultMode: updateModeSchema,
  /** Folders the scan looks into besides ~/Applications, top level only; absolute paths */
  scanFolders: z.array(z.string().startsWith("/")).max(20),
  /** Where new apps go, each in a folder of its own; installed apps stay where they are. Absolute path */
  installFolder: z.string().startsWith("/"),
  /** notify-send after the daily check */
  notifications: z.boolean(),
  /** The interface in its own window (Chromium app mode) rather than a tab of the default browser */
  ownWindow: z.boolean(),
  /** Language of the interface and the notifications; "system" follows the browser and the session */
  language: languageSchema,
  /** Light or dark colours; "system" follows the desktop */
  theme: themeSchema,
});
export type StoredSettings = z.infer<typeof storedSettingsSchema>;

/** What the API shows: never the token itself, and whether the daily check is set up */
export const settingsSchema = storedSettingsSchema.omit({ githubToken: true }).extend({
  githubToken: z.object({
    set: z.boolean(),
    fromEnvironment: z.boolean(),
    /** GitHub did not accept it (expired or revoked), so requests go without it */
    refused: z.boolean(),
  }),
  dailyCheck: z.boolean(),
  /**
   * Whether a double click on an AppImage opens Imageladen: read from the user's mimeapps.list, not stored. Null
   * while Imageladen has no start menu entry (not started from its AppImage yet), as nothing could open it then
   */
  openAppImages: z.boolean().nullable(),
  /** The home folder, so the interface can show and take paths as ~/… */
  home: z.string(),
});
export type Settings = z.infer<typeof settingsSchema>;

export const settingsUpdateSchema = storedSettingsSchema
  .partial()
  .extend({ dailyCheck: z.boolean().optional(), openAppImages: z.boolean().optional() });
export type SettingsUpdate = z.infer<typeof settingsUpdateSchema>;
