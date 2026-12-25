/**
 * The version a release tag names, for showing and for file names. Some repositories prefix their tags with what
 * the release is for (`windows-v3.3.0`, `app@1.2.0`); the version is what follows the prefix, as written, so it
 * reads like the tags without one (`v3.3.0`). The tag itself stays the identity: GitHub lookups, comparisons and
 * the stored `version` use it unchanged. A tag that names no dotted version (`build-731-0d1788a`, `UNKNOWN`)
 * is shown as it is.
 */
const PREFIXED = /^(?!v?\d).*?[-_/@ ](v?\d+(?:\.\d+)+(?:[-+_.].*)?)$/i;

export const displayVersion = (tag: string): string => PREFIXED.exec(tag)?.[1] ?? tag;

/**
 * Whether a tag stands for whatever was built last (`continuous`, `nightly`): its files are replaced under the same
 * tag, so only their digest tells one build from the next. A tag with a version or date in it names one build.
 */
export const isRolling = (tag: string): boolean => ROLLING.test(tag) && !/\d+\.\d|\d{4,}/.test(tag);

const ROLLING =
  /(^|[^a-z])(continuous|nightly|latest|rolling|tip|edge|canary|snapshot|stable|preview|unstable|testing|master|main|dev|devel)($|[^a-z])/i;

/** A build of a rolling tag that is not simply its current one: `continuous+3f2a91c0`, by its file's digest */
export const buildName = (tag: string, digest: string): string =>
  `${tag}+${digest
    .toLowerCase()
    .replace(/^sha256:/, "")
    .slice(0, 8)}`;

/** The release tag of a version: `continuous` for `continuous+3f2a91c0`, any other as it is */
export function releaseTag(version: string): string {
  const [, tag] = /^(.+)\+[0-9a-f]{8}$/.exec(version) ?? [];
  return tag !== undefined && isRolling(tag) ? tag : version;
}
