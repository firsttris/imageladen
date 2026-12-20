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
] as const;

export const apiErrorSchema = z.object({
  code: z.enum(errorCodes),
  params: z.record(z.string(), z.union([z.string(), z.number()])).optional(),
});

export type ApiError = z.infer<typeof apiErrorSchema>;
export type ErrorCode = (typeof errorCodes)[number];
