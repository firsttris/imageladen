/** "~/AppImages" as the full path; a path that is not under ~ stays as it is */
export const expandHome = (path: string, home: string): string =>
  path === "~" ? home : path.startsWith("~/") ? `${home}${path.slice(1)}` : path;

/** The full path shown as ~/… when it lies in the home folder */
export const tildePath = (path: string, home: string): string =>
  path === home ? "~" : path.startsWith(`${home}/`) ? `~${path.slice(home.length)}` : path;

/** A folder typed in, as the full path to store; undefined when it is no absolute path or already listed */
export function folderToAdd(typed: string, home: string, folders: string[]): string | undefined {
  const path = expandHome(typed.trim(), home).replace(/(.)\/+$/, "$1");
  return path.startsWith("/") && !folders.includes(path) ? path : undefined;
}
