/**
 * The version a release tag names, for showing and for file names. Some repositories prefix their tags with what
 * the release is for (`windows-v3.3.0`, `app@1.2.0`); the version is what follows the prefix, as written, so it
 * reads like the tags without one (`v3.3.0`). The tag itself stays the identity: GitHub lookups, comparisons and
 * the stored `version` use it unchanged. A tag that names no dotted version (`build-731-0d1788a`, `UNKNOWN`)
 * is shown as it is.
 */
const PREFIXED = /^(?!v?\d).*?[-_/@ ](v?\d+(?:\.\d+)+(?:[-+_.].*)?)$/i;

export const displayVersion = (tag: string): string => PREFIXED.exec(tag)?.[1] ?? tag;
