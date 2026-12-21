import { existsSync } from "node:fs";
import type { ScanItem } from "../../shared/scan.ts";
import type { Context } from "../context.ts";
import { sha256 } from "../installer/download.ts";
import { findByDigest, listInstalled } from "../registry/index.ts";

/**
 * Marks the scan's finds that are the same file as an installed version (PLAN.md, "Recognising an AppImage by
 * its digest"): Gear Lever's folder can hold two copies of one AppImage under different names, and adopting
 * both would make two apps. Only a file of the size of an installed version is read, so a scan stays cheap; a
 * digest is remembered for as long as the file's size and time stay the same.
 */

/**
 * The installed version whose file has this digest and is still on disk: a record whose file is gone is no
 * copy, and adopting the file again brings that version back
 */
export const installedTwin = (ctx: Context, digest: string) =>
  findByDigest(ctx.db, digest, (version) => existsSync(version.file));

const known = new Map<string, string>();

async function digestOf(item: ScanItem): Promise<string> {
  const key = `${item.path}\0${item.size}\0${item.modifiedAt}`;
  const cached = known.get(key);
  if (cached) return cached;
  const digest = await sha256(item.path);
  known.set(key, digest);
  return digest;
}

export async function markDuplicates(ctx: Context, items: ScanItem[]): Promise<ScanItem[]> {
  const sizes = new Set(listInstalled(ctx.db).flatMap((app) => app.versions.map((version) => version.size)));
  return Promise.all(
    items.map(async (item) => {
      if (!sizes.has(item.size)) return item;
      const twin = await digestOf(item)
        .then((digest) => installedTwin(ctx, digest))
        .catch(() => undefined);
      return twin
        ? { ...item, duplicate: { app: twin.app.id, name: twin.app.name, version: twin.version } }
        : item;
    }),
  );
}
