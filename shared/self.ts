import { z } from "zod";

/**
 * Imageladen as an app among the others (PLAN.md, "First start and system integration"): it sets itself up
 * under this id and updates itself from its own releases, with the same logic as every other app.
 */
export const SELF = {
  id: "imageladen",
  name: "Imageladen",
  repo: "firsttris/imageladen",
  category: "system",
  /** The command on PATH: `~/.local/bin/laden`, a link to the active version */
  command: "laden",
} as const;

/** The tag of a version, as the releases name it and the registry stores it */
export const selfTag = (version: string) => `v${version}`;

/** What the sidebar shows about Imageladen itself (`GET /api/self`); versions as tags, null when not set up */
export const selfStatusSchema = z.object({
  /** The version of the running program */
  running: z.string(),
  /** The active installed version, which the next start runs; null while Imageladen is not set up */
  installed: z.string().nullable(),
  /** A newer release to update to, null when there is none or the app is pinned */
  update: z.string().nullable(),
});
export type SelfStatus = z.infer<typeof selfStatusSchema>;

/** What the sidebar offers: an update, a restart into the installed version, or nothing */
export type SelfOffer =
  { kind: "update"; version: string } | { kind: "restart"; version: string } | undefined;

export function selfOffer(status: SelfStatus): SelfOffer {
  if (status.update) return { kind: "update", version: status.update };
  if (status.installed && status.installed !== status.running)
    return { kind: "restart", version: status.installed };
  return undefined;
}
