import type { Release } from "../../shared/github.ts";
import type { InstalledApp } from "../../shared/installed.ts";
import { releaseTag } from "../../shared/tag.ts";

/** One row of the "Switch version" dialog (mockup: Versionen) */
export type VersionRow = {
  version: string;
  publishedAt: string | null;
  size: number | null;
  note: "active" | "on_disk" | "latest" | "download";
  action: "none" | "switch_back" | "switch_to" | "install" | "download";
};

const strip = (tag: string) => tag.replace(/^v/i, "");
const same = (a: string, b: string) => a === b || strip(a) === strip(b);

/**
 * The releases, newest first, with the versions on disk that are no longer among them at the end. A version on
 * disk is switched to at once; older than the active one that is "Switch back", as in the mockup.
 */
export function versionRows(app: InstalledApp, releases: Release[] = []): VersionRow[] {
  const latest = releases.find((release) => !release.prerelease)?.tag;
  const at = (tag: string) => releases.findIndex((release) => same(release.tag, tag));
  const active = at(app.activeVersion);
  const row = (
    version: string,
    publishedAt: string | null,
    size: number | null,
    index: number,
  ): VersionRow => {
    const onDisk = app.versions.some((item) => same(item.version, version));
    if (same(version, app.activeVersion))
      return { version, publishedAt, size, note: "active", action: "none" };
    if (onDisk) {
      const older = active !== -1 && (index === -1 || index > active);
      return { version, publishedAt, size, note: "on_disk", action: older ? "switch_back" : "switch_to" };
    }
    return version === latest
      ? { version, publishedAt, size, note: "latest", action: "install" }
      : { version, publishedAt, size, note: "download", action: "download" };
  };
  const listed = releases.map((release, index) => {
    const asset = release.assets.find((item) => /\.appimage$/i.test(item.name));
    return row(release.tag, release.publishedAt, asset?.size ?? null, index);
  });
  const local = app.versions
    .filter((item) => at(item.version) === -1)
    .map((item) => row(item.version, item.installedAt, item.size, -1));
  return [...listed, ...local];
}

/**
 * What an update brings: the releases, newest first, after the installed one up to the newest. Previews on the way
 * are left out, as nobody is updated to them; the installed one missing (deleted, or further back than the list
 * goes) leaves only the newest, as nothing tells how many lie between.
 */
export function releasesSince<R extends Release>(releases: R[], installed: string, latest: string): R[] {
  const from = releases.findIndex((release) => same(release.tag, releaseTag(latest)));
  const to = releases.findIndex((release) => same(release.tag, releaseTag(installed)));
  if (from === -1) return [];
  return releases
    .slice(from, to > from ? to : from + 1)
    .filter((release, index) => index === 0 || !release.prerelease);
}
