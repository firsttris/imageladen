import { m } from "@/paraglide/messages.js";
import type { UpdateMode } from "../../shared/installed.ts";

/** The name of each update mode, on the installed page and in the settings */
export const modeName: Record<UpdateMode, () => string> = {
  auto: m.mode_auto,
  notify: m.mode_notify,
  manual: m.mode_manual,
};
