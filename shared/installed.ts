import { z } from "zod";
import { buildName, isRolling, releaseTag } from "./tag.ts";

/** An installed app as the API, the command line and the interface see it (PLAN.md, module `registry`) */
export const updateModes = ["auto", "notify", "manual"] as const;
export const updateModeSchema = z.enum(updateModes);
export type UpdateMode = z.infer<typeof updateModeSchema>;

export const installedVersionSchema = z.object({
  version: z.string(),
  file: z.string(),
  asset: z.string(),
  size: z.number(),
  digest: z.string(),
  pinned: z.boolean(),
  installedAt: z.string(),
  activatedAt: z.string().nullable(),
});

export const installedAppSchema = z.object({
  id: z.string(),
  name: z.string(),
  repo: z.string(),
  /** `local`: adopted without a known repository, so it gets no updates */
  source: z.enum(["catalog", "github", "local"]),
  activeVersion: z.string(),
  mode: updateModeSchema,
  desktopFile: z.string(),
  iconFiles: z.array(z.string()),
  installedAt: z.string(),
  updatedAt: z.string(),
  /** The newest version the last update check found; null before the first check */
  latestVersion: z.string().nullable(),
  checkedAt: z.string().nullable(),
  /** The file chosen among several, with the version taken out (`{version}`); later updates take the same */
  assetChoice: z.string().nullable(),
  /** Started without access to the user's files; missing in what the demo stored before */
  sandbox: z.boolean().default(false),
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

/** Switching to a version, from disk or downloaded again, and pinning it (PLAN.md, `updater`) */
export const versionRequestSchema = z.object({
  version: z.string().min(1),
  pin: z.boolean().optional(),
  asset: z.string().optional(),
});
export type VersionRequest = z.infer<typeof versionRequestSchema>;

/** Updating an app; `asset` names the file when the release has several for this machine */
export const updateRequestSchema = z.object({ asset: z.string().min(1).optional() });

/** Opening an app; `extractAndRun` starts it unpacked, for a system without libfuse2 */
export const openRequestSchema = z.object({ extractAndRun: z.boolean().optional() });

/** Whether an app starts without access to the user's files */
export const sandboxRequestSchema = z.object({ on: z.boolean() });

export const modeRequestSchema = z.object({ mode: updateModeSchema });

/** What the update check found for one app */
export const updateStatusSchema = z.object({
  app: z.string(),
  current: z.string(),
  latest: z.string().nullable(),
  available: z.boolean(),
  pinned: z.boolean(),
  error: z.string().optional(),
});
export type UpdateStatus = z.infer<typeof updateStatusSchema>;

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

/** The version an app is pinned to, if any: an app holds at most one pin */
export const pinnedVersion = (app: InstalledApp): string | undefined =>
  app.versions.find((version) => version.pinned)?.version;

/** The newer version the last check found, also for a pinned app (which shows it but does not install it) */
export function newerVersion(app: InstalledApp): string | undefined {
  const { latestVersion, activeVersion } = app;
  if (latestVersion === null || latestVersion === activeVersion) return undefined;
  // A new build of a rolling release is found under a name of its own and has the plain tag once it is installed
  const active = app.versions.find((version) => version.version === activeVersion);
  return active && buildOf(active) === latestVersion ? undefined : latestVersion;
}

/** The name that tells this build of a rolling release from the others; the version itself for any other */
export const buildOf = ({ version, digest }: Pick<InstalledVersion, "version" | "digest">): string =>
  isRolling(releaseTag(version)) ? buildName(releaseTag(version), digest) : version;

/** An update to install: a newer version and no pin */
export const pendingUpdate = (app: InstalledApp): string | undefined =>
  pinnedVersion(app) === undefined ? newerVersion(app) : undefined;

/** How long an update is new enough to be the likely reason when the app does not start any more */
const NEW_FOR_MS = 14 * 24 * 60 * 60 * 1000;

/** The version an update replaced not long ago, still on disk: the way back when the new one does not start */
export function versionBefore(app: InstalledApp, now = Date.now()): string | undefined {
  const active = app.versions.find((version) => version.version === app.activeVersion);
  if (!active?.activatedAt || now - Date.parse(active.activatedAt) > NEW_FOR_MS) return undefined;
  const { installedAt } = active;
  return app.versions
    .filter((version) => version.activatedAt !== null && version.installedAt < installedAt)
    .toSorted((a, b) => (b.activatedAt ?? "").localeCompare(a.activatedAt ?? ""))[0]?.version;
}

/** What an app takes on disk, with every version still there */
export const diskUse = (app: InstalledApp): number =>
  app.versions.reduce((sum, version) => sum + version.size, 0);

/**
 * The versions that can go to free space: all but the active and the pinned one. None without a repository, as they
 * could not be downloaded again.
 */
export const oldVersions = (app: InstalledApp): InstalledVersion[] =>
  app.repo === "" ? [] : app.versions.filter((item) => item.version !== app.activeVersion && !item.pinned);
