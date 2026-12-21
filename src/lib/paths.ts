/**
 * An absolute path in its plain form, as Node's `path.posix.normalize` gives it: no `//`, `.` or trailing slash,
 * `..` resolved; so a folder typed in two ways is found as the same one
 */
export function normalizePath(path: string): string {
  const parts = path.split("/").reduce<string[]>((kept, part) => {
    if (part === "..") return kept.slice(0, -1);
    return part === "" || part === "." ? kept : kept.concat(part);
  }, []);
  return `/${parts.join("/")}`;
}

/** "~/AppImages" as the full path; a path that is not under ~ stays as it is */
export const expandHome = (path: string, home: string): string =>
  path === "~"
    ? normalizePath(home)
    : path.startsWith("~/")
      ? `${normalizePath(home)}${path.slice(1)}`
      : path;

/** The full path shown as ~/… when it lies in the home folder */
export function tildePath(path: string, home: string): string {
  const base = normalizePath(home);
  return path === base ? "~" : path.startsWith(`${base}/`) ? `~${path.slice(base.length)}` : path;
}

/** ~/Applications, which the scan always looks in */
export const applicationsFolder = (home: string): string => `${normalizePath(home)}/Applications`;

/**
 * A folder typed in, as the full path to store; undefined when it is no absolute path or already listed,
 * ~/Applications included
 */
export function folderToAdd(typed: string, home: string, folders: string[]): string | undefined {
  const expanded = expandHome(typed.trim(), home);
  if (!expanded.startsWith("/")) return undefined;
  const path = normalizePath(expanded);
  const listed = [applicationsFolder(home), ...folders].map(normalizePath);
  return listed.includes(path) ? undefined : path;
}

/** A folder typed in as the full path, `~/…` included; undefined when it is no absolute path */
export function typedFolder(typed: string, home: string): string | undefined {
  const expanded = expandHome(typed.trim(), home);
  return expanded.startsWith("/") ? normalizePath(expanded) : undefined;
}
