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
