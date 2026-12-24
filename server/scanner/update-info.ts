import { elfSection, text, withFile } from "../appimage/elf.ts";

/**
 * The update information an AppImage carries (AppImage specification, draft.md, "Update information"): type 2
 * in the ELF section `.upd_info`, type 1 in the ISO 9660 volume descriptor at offset 33651. Only bytes are
 * read; the file is never run.
 */

const ISO_OFFSET = 33651;

/** `AI` and the type at offset 8, which the specification asks of every AppImage */
export const hasAppImageMagic = (file: string): boolean =>
  withFile(file, ({ read }) => {
    const head = read(0, 11);
    return head[8] === 0x41 && head[9] === 0x49 && (head[10] === 1 || head[10] === 2);
  }) ?? false;

/** The update information of an AppImage, or undefined when it has none or cannot be read */
export function readUpdateInfo(file: string): string | undefined {
  return withFile(file, (reader) => {
    const head = reader.read(0, 16);
    const type = head[8] === 0x41 && head[9] === 0x49 ? head[10] : undefined;
    const data = type === 1 ? reader.read(ISO_OFFSET, 512) : elfSection(reader, ".upd_info");
    const info = data ? text(data) : "";
    return info === "" ? undefined : info;
  });
}

export type UpdateInfo = { transport: string; repo?: string; tag?: string; pattern?: string };

/** `gh-releases-zsync|owner|repo|tag|file.zsync` names a GitHub repository; other transports do not */
export function parseUpdateInfo(info: string): UpdateInfo {
  const [transport = "", owner, repo, tag, pattern] = info.split("|");
  // `.` and `..` are no GitHub names; as a path segment they would lead out of ~/Applications
  const valid = (part?: string) =>
    part !== undefined && part !== "." && part !== ".." && /^[A-Za-z0-9_.-]+$/.test(part);
  return transport === "gh-releases-zsync" && valid(owner) && valid(repo)
    ? { transport, repo: `${owner}/${repo}`, tag, pattern }
    : { transport };
}
