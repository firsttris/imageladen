import { z } from "zod";

/** An installed app as the API, the command line and the interface see it (PLAN.md, module `registry`) */
export const updateModes = ["auto", "notify", "manual"] as const;
export const updateModeSchema = z.enum(updateModes);

export const installedVersionSchema = z.object({
  version: z.string(),
  file: z.string(),
  asset: z.string(),
  size: z.number(),
  digest: z.string(),
  pinned: z.boolean(),
  installedAt: z.string(),
});

export const installedAppSchema = z.object({
  id: z.string(),
  name: z.string(),
  repo: z.string(),
  source: z.enum(["catalog", "github"]),
  activeVersion: z.string(),
  mode: updateModeSchema,
  desktopFile: z.string(),
  iconFiles: z.array(z.string()),
  installedAt: z.string(),
  updatedAt: z.string(),
  versions: z.array(installedVersionSchema),
});
export type InstalledApp = z.infer<typeof installedAppSchema>;
export type InstalledVersion = z.infer<typeof installedVersionSchema>;

/** What to install: a catalog id or a repository, optionally a version and the exact file */
export const installRequestSchema = z.object({
  app: z.string().min(1),
  version: z.string().optional(),
  asset: z.string().optional(),
});
export type InstallRequest = z.infer<typeof installRequestSchema>;

/** Progress of an install, sent as Server-Sent Events and printed by the command line */
export const progressSchema = z.discriminatedUnion("phase", [
  z.object({
    phase: z.literal("download"),
    app: z.string(),
    received: z.number(),
    total: z.number().nullable(),
  }),
  z.object({
    phase: z.literal("setup"),
    app: z.string(),
    step: z.enum(["checksum", "extract", "integrate"]),
  }),
  z.object({ phase: z.literal("done"), app: z.string(), version: z.string() }),
  z.object({
    phase: z.literal("error"),
    app: z.string(),
    code: z.string(),
    params: z.record(z.string(), z.union([z.string(), z.number()])).optional(),
  }),
]);
export type Progress = z.infer<typeof progressSchema>;
