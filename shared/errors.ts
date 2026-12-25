import { z } from "zod";

/**
 * Errors travel as a code with parameters; only the interface translates them (PLAN.md, "Localization").
 * The command line prints the code and maps it to an exit code.
 */
export const errorCodes = [
  "unauthorized",
  "forbidden_origin",
  "not_found",
  "invalid_input",
  "internal",
  "catalog_unavailable",
  "rate_limited",
  "github_unavailable",
  "no_release",
  "version_not_found",
  "no_matching_asset",
  "ambiguous_asset",
  "download_interrupted",
  "checksum_mismatch",
  "disk_full",
  "busy",
  "not_installed",
  "cancelled",
  "pinned",
  "version_not_on_disk",
  "not_appimage",
  "incomplete_file",
  "already_installed",
  "duplicate",
  "not_scanned",
  "fuse_missing",
  "open_failed",
  "sandbox_unavailable",
  "timer_failed",
  "token_refused",
  "folder_unavailable",
  "self_not_set_up",
  "handler_failed",
  /** Said by the interface itself: the service has ended or cannot be reached */
  "service_unreachable",
  /** The demo on GitHub Pages: what needs the computer (scan, start, system settings) */
  "not_in_demo",
] as const;

/** Codes the interface shows as "Something went wrong": they mean a bug or a misused API, not a user's case */
export const genericErrors: readonly ErrorCode[] = [
  "unauthorized",
  "forbidden_origin",
  "invalid_input",
  "internal",
];

/** A file to choose from when a release has several for this machine (`ambiguous_asset`) */
export const candidateSchema = z.object({ name: z.string(), size: z.number().nullable() });
export type Candidate = z.infer<typeof candidateSchema>;

export const apiErrorSchema = z.object({
  code: z.enum(errorCodes),
  params: z.record(z.string(), z.union([z.string(), z.number()])).optional(),
  candidates: z.array(candidateSchema).optional(),
});

export type ApiError = z.infer<typeof apiErrorSchema>;
export type ErrorCode = (typeof errorCodes)[number];
