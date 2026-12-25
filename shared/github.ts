import { z } from "zod";

/** A release as the interface, the command line and the installer see it */
export const assetSchema = z.object({
  name: z.string(),
  size: z.number().nullable(),
  url: z.string(),
  /** `sha256:<hex>` where GitHub offers it */
  digest: z.string().nullable(),
});
export type Asset = z.infer<typeof assetSchema>;

export const releaseSchema = z.object({
  tag: z.string(),
  name: z.string(),
  publishedAt: z.string().nullable(),
  prerelease: z.boolean(),
  /** The notes as written: Markdown from the API, plain text from the feed */
  notes: z.string(),
  url: z.string(),
  /** Empty when the releases came from the Atom feed, which lists no files */
  assets: z.array(assetSchema),
});
export type Release = z.infer<typeof releaseSchema>;

/** A release with its notes as sanitized HTML, for the interface */
export const shownReleaseSchema = releaseSchema.extend({ notesHtml: z.string() });
export type ShownRelease = z.infer<typeof shownReleaseSchema>;

/** `api`: GitHub API; `feed`: releases.atom after the rate limit was reached (no files, no sizes) */
export const releasesResultSchema = z.object({
  source: z.enum(["api", "feed"]),
  releases: z.array(shownReleaseSchema),
});
export type ReleasesResult = z.infer<typeof releasesResultSchema>;

/** What installing the newest release would download: the file for this machine, or those to choose from */
export const downloadInfoSchema = z.object({
  version: z.string(),
  files: z.array(z.object({ name: z.string(), size: z.number().nullable(), checksum: z.boolean() })),
});
export type DownloadInfo = z.infer<typeof downloadInfoSchema>;

export const readmeSchema = z.object({
  /** Sanitized HTML with links and images pointing to GitHub */
  html: z.string(),
  /** Pictures for the gallery: no badges, logos or tiny images */
  images: z.array(z.object({ src: z.string(), alt: z.string() })),
  /** The README on GitHub */
  url: z.string(),
});
export type Readme = z.infer<typeof readmeSchema>;
