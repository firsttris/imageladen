import { z } from "zod";
import { updateModeSchema } from "./installed.ts";

/** The installed apps as a file, to install the same ones on another computer (PLAN.md, "Taking the apps along") */
const listedAppSchema = z.object({
  id: z.string().min(1),
  name: z.string(),
  /** `owner/repo` on GitHub */
  repo: z.string().regex(/^(?!\.{1,2}\/)[\w.-]+\/(?!\.{1,2}$)[\w.-]+$/),
  mode: updateModeSchema,
  /** The version it is pinned to; without one the newest is installed */
  pinned: z.string().min(1).optional(),
  /** Which of several files of a release, with the version taken out (`variantOf` in server/assets) */
  variant: z.string().min(1).optional(),
});
export type ListedApp = z.infer<typeof listedAppSchema>;

export const appListSchema = z.object({ imageladen: z.literal(1), apps: z.array(listedAppSchema) });
export type AppList = z.infer<typeof appListSchema>;

/** `left`: the names of apps that cannot be listed, as no repository is known for them */
export type AppListExport = { list: AppList; left: string[] };

/** What an import began: jobs with progress for `started`; `failed` with the reason, as an API error */
export type ImportStarted = {
  started: { id: string; name: string }[];
  present: string[];
  failed: { name: string; error: { code: string; params?: Record<string, string | number> } }[];
};
