import { z } from "zod";

/** An AppImage on disk that Imageladen does not manage yet (PLAN.md, module `scanner`) */
export const scanItemSchema = z.object({
  path: z.string(),
  name: z.string(),
  size: z.number(),
  modifiedAt: z.string(),
  updateInfo: z.string().nullable(),
  /** The repository from the update information or the catalog match */
  repo: z.string().nullable(),
  /** The catalog app the file belongs to, when its name or repository says so */
  app: z.object({ id: z.string(), name: z.string() }).nullable(),
  /** The version as the file name gives it */
  version: z.string().nullable(),
  /** The installed app whose version is the same file (same SHA-256): adopting it would make a second app */
  duplicate: z.object({ app: z.string(), name: z.string(), version: z.string() }).nullable(),
  /** Its end is missing, as after a download that broke off: it cannot start */
  incomplete: z.boolean(),
});
export type ScanItem = z.infer<typeof scanItemSchema>;

export const adoptRequestSchema = z.object({
  path: z.string().min(1),
  repo: z.string().optional(),
});
