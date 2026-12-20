import { EXIT } from "../../shared/exit-codes.ts";
import { versionInfo } from "../../shared/version.ts";
import type { Context } from "../context.ts";
import { ownImage, setUpSelf } from "../self/index.ts";
import { fromFailure } from "./failure.ts";
import { failure, type Outcome, success } from "./output.ts";

export const setupHelp = `usage: laden setup [--json]

Sets Imageladen up from the AppImage it runs from, as the first start does, without opening the interface:
it moves to ~/Applications/imageladen, gets a start menu entry, the command laden in ~/.local/bin (when that
name is free) and the daily update check. From then on it updates itself like every other app. Once it is set
up, this changes nothing.

examples:
  ./Imageladen-x86_64.AppImage setup`;

export async function setupCommand(ctx: Context): Promise<Outcome> {
  const image = ownImage(ctx.env);
  if (!image)
    return failure(
      "not_appimage",
      EXIT.error,
      "laden setup runs from the Imageladen AppImage, not from a binary",
    );
  const result = await setUpSelf(ctx, image, versionInfo.version);
  if ("ok" in result) return fromFailure(result);
  const timer = result.state === "set_up" && result.timer && !result.timer.ok ? result.timer.code : undefined;
  return success(
    { state: result.state, version: result.app.activeVersion, ...(timer ? { timer } : {}) },
    result.state === "managed"
      ? `Imageladen ${result.app.activeVersion} is already set up`
      : `Imageladen ${result.app.activeVersion} is set up${timer ? "; the daily update check is not (see laden settings)" : ""}`,
  );
}
