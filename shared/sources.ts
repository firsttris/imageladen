import { z } from "zod";

/** What "Add from GitHub" shows before installing a repository outside the catalog (mockup: Hinzufuegen) */
export const githubPreviewRequestSchema = z.object({ url: z.string().min(1) });

export const previewAssetSchema = z.object({
  name: z.string(),
  size: z.number().nullable(),
  arches: z.array(z.string()),
  /** Built for this machine */
  fits: z.boolean(),
});

export const githubPreviewSchema = z.object({
  repo: z.string(),
  name: z.string(),
  description: z.string().nullable(),
  stars: z.number().nullable(),
  /** The catalog app of this repository: the interface opens its page instead */
  catalogId: z.string().nullable(),
  /** The installed app of this repository */
  installedId: z.string().nullable(),
  release: z.object({ tag: z.string(), publishedAt: z.string().nullable() }).nullable(),
  assets: z.array(previewAssetSchema),
  /** The file the installer would take; null when it cannot choose on its own */
  suggested: z.string().nullable(),
  hasReadme: z.boolean(),
});
export type GithubPreview = z.infer<typeof githubPreviewSchema>;
