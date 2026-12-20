import { z } from "zod";
import { categorySchema, repoSchema } from "../shared/catalog.ts";

/** Manual corrections per AM id, maintained by pull request (PLAN.md, "Manual corrections") */
export const overrideSchema = z
  .object({
    category: categorySchema,
    repo: repoSchema,
    assetPattern: z.string(),
    icon: z.string(),
    screenshot: z.string(),
    name: z.string(),
    blocked: z.boolean(),
  })
  .partial();
export type Override = z.infer<typeof overrideSchema>;

export const overridesSchema = z.object({
  $comment: z.string().optional(),
  apps: z.record(z.string(), overrideSchema),
});
export type Overrides = z.infer<typeof overridesSchema>;
