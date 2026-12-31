import { installedAppSchema } from "../../shared/installed.ts";
import type { ScanItem } from "../../shared/scan.ts";
import { ensureCatalog } from "../catalog/index.ts";
import type { Context } from "../context.ts";
import { adopt, planAdopt } from "../scanner/adopt.ts";
import { markDuplicates } from "../scanner/duplicates.ts";
import { scan } from "../scanner/index.ts";
import { fromFailure, isFailure, progressPrinter } from "./failure.ts";
import { type Io, type Outcome, success, usage } from "./output.ts";

export const scanHelp = `usage: laden scan [--json]

Lists the AppImages in ~/Applications, ~/AppImages, ~/Downloads and the folders you added (scan-folders in
\`laden settings\`) that Imageladen does not manage yet, with the repository their update information or the
catalog names.

examples:
  laden scan
  laden scan --json`;

export const adoptHelp = `usage: laden adopt <path> [--repo owner/repo] [--id id] [--version v] [--dry-run] [--json]

Takes an AppImage that is already on disk under management: it moves to ~/Applications/<id>/ and gets a start
menu entry. With a known repository (from its update information, the catalog or --repo) it gets updates,
and the release whose file has the same SHA-256 names its version; without one it stays as it is. A file that
is the same as an installed version (same SHA-256) is not adopted a second time and stays where it is.

examples:
  laden adopt ~/Downloads/Bruno_2.3.0_x86_64.AppImage
  laden adopt ~/Downloads/tool.AppImage --repo owner/tool --version v1.0.0`;

const line = (item: ScanItem) =>
  `${item.path}\n  ${[item.app ? `catalog: ${item.app.id}` : "", item.repo ? `repo: ${item.repo}` : "no repository", item.version ? `version: ${item.version}` : "", item.incomplete ? "incomplete: the end of the file is missing" : "", item.duplicate ? `same file as the installed ${item.duplicate.app} ${item.duplicate.version}` : ""].filter(Boolean).join(", ")}`;

export async function scanCommand(ctx: Context): Promise<Outcome> {
  await ensureCatalog(ctx.catalog).catch(() => undefined);
  const items = await markDuplicates(ctx, scan(ctx));
  return success(items, items.length > 0 ? items.map(line).join("\n") : "no AppImages to adopt");
}

export type AdoptArgs = { ref: string[]; repo?: string; id?: string; version?: string; dryRun?: boolean };

export async function adoptCommand(ctx: Context, io: Io, args: AdoptArgs): Promise<Outcome> {
  const [path] = args.ref;
  if (args.ref.length !== 1 || !path) return usage(`needs exactly one file\n\n${adoptHelp}`);
  await ensureCatalog(ctx.catalog).catch(() => undefined);
  const plan = planAdopt(ctx, path, args);
  if (isFailure(plan)) return fromFailure(plan);
  if (args.dryRun)
    return success(
      { dryRun: true, ...plan },
      `would adopt ${plan.path} as ${plan.id} ${plan.version ?? "(version from the file)"}${plan.repo ? ` from ${plan.repo}` : ", without updates"}`,
    );
  const result = await adopt(ctx, plan, progressPrinter(io));
  return isFailure(result)
    ? fromFailure(result)
    : success(
        installedAppSchema.parse(result),
        `${result.name} ${result.activeVersion} adopted: ${result.desktopFile}`,
      );
}
