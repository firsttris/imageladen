import { z } from "zod";
import pkg from "../package.json" with { type: "json" };

export const versionSchema = z.object({ name: z.literal("imageladen"), version: z.string() });
export type VersionInfo = z.infer<typeof versionSchema>;

export const versionInfo: VersionInfo = { name: "imageladen", version: pkg.version };
