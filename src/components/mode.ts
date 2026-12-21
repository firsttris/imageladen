import type { SelectOption } from "@/components/ui/select";
import { m } from "@/paraglide/messages.js";
import { type UpdateMode, updateModes } from "../../shared/installed.ts";

/** The name of each update mode, on the installed page and in the settings */
export const modeName: Record<UpdateMode, () => string> = {
  auto: m.mode_auto,
  notify: m.mode_notify,
  manual: m.mode_manual,
};

const modeHint: Record<UpdateMode, () => string> = {
  auto: m.mode_auto_hint,
  notify: m.mode_notify_hint,
  manual: m.mode_manual_hint,
};

/** The update modes as the options of a Select, each with what it does */
export const modeOptions = (): SelectOption<UpdateMode>[] =>
  updateModes.map((mode) => ({ value: mode, label: modeName[mode](), hint: modeHint[mode]() }));
