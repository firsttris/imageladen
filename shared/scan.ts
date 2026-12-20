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
});
export type ScanItem = z.infer<typeof scanItemSchema>;

export const adoptRequestSchema = z.object({
  path: z.string().min(1),
  repo: z.string().optional(),
});
