import type { Asset, DownloadInfo, Release } from "../../shared/github.ts";
import type { InstalledApp, InstalledVersion } from "../../shared/installed.ts";
import { buildName, displayVersion, isRolling, releaseTag } from "../../shared/tag.ts";

/**
 * Picks the AppImage of a release for this machine (PLAN.md, module `assets`): files ending in `.AppImage`, no
 * `.zsync`, the machine's architecture. A name that names no architecture counts only when none names this one.
 * When more than one file is left, all of them are returned and the caller asks (the command line ends with
 * the list, see `--asset`).
 */

export type Arch = "x86_64" | "aarch64" | "armhf" | "i686";

/** Spellings of each architecture in file names (regular expressions), matched as whole words */
const ALIASES: Record<Arch, string[]> = {
  x86_64: ["x86[-_]64", "amd64", "x64", "linux64"],
  aarch64: ["aarch64", "arm64", "armv8"],
  armhf: ["armhf", "armv7l", "armv7", "arm32", "armel"],
  // `x86` alone is 32 bit; `x86_64` and `x86-64` are not
  i686: ["i686", "i386", "x86(?![-_]64)", "ia32", "linux32"],
};

/** process.arch as the names in release files call it */
export const hostArch = (arch: string = process.arch): Arch | undefined =>
  ({ x64: "x86_64", arm64: "aarch64", arm: "armhf", ia32: "i686" })[arch] as Arch | undefined;

/** The architectures a file name names; `x86_64` is one word despite the underscore */
export function archesOf(name: string): Arch[] {
  const lower = name.toLowerCase();
  return (Object.keys(ALIASES) as Arch[]).filter((arch) =>
    ALIASES[arch].some((alias) => new RegExp(`(^|[^a-z0-9])${alias}($|[^a-z0-9])`).test(lower)),
  );
}

export const isAppImage = (name: string) => /\.appimage$/i.test(name);

export type Pick =
  | { ok: true; asset: Asset }
  | { ok: false; code: "no_matching_asset"; arch: Arch | undefined }
  | { ok: false; code: "ambiguous_asset"; candidates: Asset[] };

export type PickOptions = {
  arch?: Arch;
  /** `assetPattern` of the catalog entry, a regular expression on the file name */
  pattern?: string;
  /** `--asset`: the exact file name */
  name?: string;
  /** The remembered choice among several files, as `variantOf` writes it; it settles only an exact match */
  variant?: string;
};

/**
 * A file name with the release's version taken out, so the same build of a later release has the same variant:
 * `eglantine_v1.1.0_linux-x86_64-pgo.AppImage` of `v1.1.0` is `eglantine_{version}_linux-x86_64-pgo.appimage`.
 * Only the tag and long numbers are replaced, not every number: `ubuntu22.04` and `ubuntu24.04` are different builds. A name
 * without the version stays as it is (lower case), which matches the same name in a later release.
 */
export function variantOf(name: string, tag: string): string {
  const lower = name.toLowerCase();
  // The names of a prefixed tag (`desktop-v1.2.3`) mostly carry the version alone
  const version = [tag, stripV(tag), displayVersion(tag), stripV(displayVersion(tag))]
    .map((item) => item.toLowerCase())
    .find((item) => item.length > 1 && versionIn(item).test(lower));
  return (version ? lower.replace(versionIn(version, "g"), "{version}") : lower).replace(STAMP, "{stamp}");
}

/** A date or build number of eight digits or more differs in every release, whatever its tag says */
const STAMP = /(?<!\d)\d{8,}(?!\d)/g;

/** The version where it stands alone: `22.0` is not the version in `ubuntu22.04` */
const versionIn = (version: string, flags = "") =>
  new RegExp(`(?<![0-9]|[0-9]\\.)${version.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?![0-9]|\\.[0-9])`, flags);

export function pickAsset(
  release: Release,
  { arch = hostArch(), pattern, name, variant }: PickOptions = {},
): Pick {
  const appImages = release.assets.filter((asset) => isAppImage(asset.name));
  if (name !== undefined) {
    const named = appImages.find((asset) => asset.name === name);
    return named ? { ok: true, asset: named } : { ok: false, code: "no_matching_asset", arch };
  }
  const matching = pattern
    ? appImages.filter((asset) => safeRegExp(pattern)?.test(asset.name) ?? true)
    : appImages;
  const forArch = matching.filter((asset) => arch !== undefined && archesOf(asset.name).includes(arch));
  // A name without an architecture is the x86_64 build in nearly every project that has one
  const neutral = matching.filter((asset) => archesOf(asset.name).length === 0);
  const candidates = forArch.length > 0 ? forArch : arch === "x86_64" ? neutral : [];
  const [only] = candidates;
  if (candidates.length === 1 && only) return { ok: true, asset: only };
  if (candidates.length === 0) return { ok: false, code: "no_matching_asset", arch };
  const same = candidates.filter((asset) => variantOf(asset.name, release.tag) === variant);
  const [chosen] = same;
  if (variant !== undefined && same.length === 1 && chosen) return { ok: true, asset: chosen };
  return { ok: false, code: "ambiguous_asset", candidates };
}

const safeRegExp = (source: string) => {
  try {
    return new RegExp(source, "i");
  } catch {
    return undefined;
  }
};

export type ReleasePick = { release: Release; pick: Pick };

/**
 * The release to install: the given version (tag, with or without a leading `v`), else the newest release that
 * is no pre-release and has an AppImage for this machine (projects that publish Windows builds first leave
 * a release without one now and then). Drafts never come from the API without a token.
 */
export function pickRelease(
  releases: Release[],
  options: PickOptions & { version?: string } = {},
): ReleasePick | { ok: false; code: "version_not_found"; version: string } | undefined {
  const { version } = options;
  if (version !== undefined) {
    const strip = (tag: string) => tag.replace(/^v/i, "");
    const release = releases.find((item) => item.tag === version || strip(item.tag) === strip(version));
    return release
      ? { release, pick: pickAsset(release, options) }
      : { ok: false, code: "version_not_found", version };
  }
  const stable = releases.filter((release) => !release.prerelease);
  // An ambiguous newest release is still the newest: the caller lists its files instead of falling back
  const withAsset = stable.find((release) => {
    const pick = pickAsset(release, options);
    return pick.ok || pick.code === "ambiguous_asset";
  });
  const release = withAsset ?? stable[0];
  return release ? { release, pick: pickAsset(release, options) } : undefined;
}

const stripV = (tag: string) => tag.replace(/^v/i, "");
export const sameTag = (a: string, b: string) => a === b || stripV(a) === stripV(b);

/** Whether `latest` is newer than `current`, by the order of the releases (newest first) */
export function isNewer(tags: string[], latest: string | null, current: string): boolean {
  if (latest === null || sameTag(latest, current)) return false;
  const at = (tag: string) => tags.findIndex((item) => sameTag(item, tag));
  return at(current) === -1 || at(latest) < at(current);
}

/**
 * Whether an app follows a rolling release that is still there: another release is no update for it, wherever it
 * stands in the list, as the user chose the builds of this one
 */
export const follows = (releases: Release[], version: string): boolean => {
  const tag = releaseTag(version);
  return isRolling(tag) && releases.some((release) => release.tag === tag);
};

/**
 * What an update check of these releases finds once `current` is active: the newest release when it is newer,
 * else `current` itself
 */
export function latestFor(releases: Release[], current: string, pattern?: string): string {
  if (follows(releases, current)) return current;
  const chosen = pickRelease(releases, { pattern });
  const latest = chosen && "pick" in chosen ? chosen.release.tag : null;
  return latest !== null &&
    isNewer(
      releases.map((release) => release.tag),
      latest,
      current,
    )
    ? latest
    : current;
}

/** The files an install would download or ask about, for the facts of the detail page; none without a match */
export function downloadInfo(releases: Release[], options: PickOptions = {}): DownloadInfo | undefined {
  const chosen = pickRelease(releases, options);
  if (!chosen || !("pick" in chosen)) return undefined;
  const { pick, release } = chosen;
  const files = pick.ok ? [pick.asset] : pick.code === "ambiguous_asset" ? pick.candidates : [];
  if (files.length === 0) return undefined;
  return {
    version: release.tag,
    files: files.map(({ name, size, digest }) => ({ name, size, checksum: digest !== null })),
  };
}

/**
 * What settles a release with several files for this machine: the choice remembered for the app, else the
 * installed file's name with its version taken out. A remembered choice that matches no file or several is not
 * replaced by a guess; the release stays ambiguous and the user is asked.
 */
export function variantFor(app: InstalledApp): string | undefined {
  const active = app.versions.find((version) => version.version === app.activeVersion);
  // Once more, as a choice stored by an earlier version may still hold what `variantOf` takes out by now. Not the
  // version when that is gone already: `v64` would also be found in `x86_64`
  if (app.assetChoice !== null)
    return app.assetChoice.includes("{version}")
      ? app.assetChoice.replace(STAMP, "{stamp}")
      : variantOf(app.assetChoice, releaseTag(app.activeVersion));
  return active ? variantOf(active.asset, releaseTag(active.version)) : undefined;
}

/** Whether a rolling release was built anew since this version was installed; without a digest nobody can tell */
export const isRebuilt = (installed: InstalledVersion, tag: string, digest: string | null): boolean =>
  isRolling(tag) &&
  releaseTag(installed.version) === tag &&
  digest?.startsWith("sha256:") === true &&
  digest.toLowerCase() !== installed.digest.toLowerCase();

/**
 * The newer build of the rolling release an app follows, as the version an update check stores: by its digest, as
 * the tag stays the same
 */
export function newerBuild(app: InstalledApp, releases: Release[], pattern?: string): string | undefined {
  const active = app.versions.find((version) => version.version === app.activeVersion);
  const release = releases.find((item) => item.tag === releaseTag(app.activeVersion));
  if (!active || !release) return undefined;
  const pick = pickAsset(release, { pattern, variant: variantFor(app) });
  const assets = pick.ok ? [pick.asset] : pick.code === "ambiguous_asset" ? pick.candidates : [];
  const [first] = assets;
  return first?.digest && assets.every(({ digest }) => isRebuilt(active, release.tag, digest))
    ? buildName(release.tag, first.digest)
    : undefined;
}
