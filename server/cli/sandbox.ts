import { installedAppSchema } from "../../shared/installed.ts";
import type { Context } from "../context.ts";
import { setSandbox } from "../installer/sandbox/switch.ts";
import { fromFailure, isFailure } from "./failure.ts";
import { type Outcome, success, usage } from "./output.ts";

export const sandboxHelp = `usage: laden sandbox <id> <on|off> [--json]

Starts an app without access to your files (on), or as usual (off). A restricted app has a home folder of its
own; of your files it sees Downloads and those it is opened with. It needs bubblewrap (bwrap). The change
applies from the app's next start.

examples:
  laden sandbox bruno on`;

export async function sandboxCommand(ctx: Context, args: { ref: string[] }): Promise<Outcome> {
  const [id, state] = args.ref;
  if (args.ref.length !== 2 || !id || (state !== "on" && state !== "off"))
    return usage(`needs an app and on or off\n\n${sandboxHelp}`);
  const app = await setSandbox(ctx, id, state === "on");
  if (isFailure(app)) return fromFailure(app);
  const text = app.sandbox ? "starts without access to your files" : "starts with access to your files";
  return success(installedAppSchema.parse(app), `${app.name}: ${text}`);
}
