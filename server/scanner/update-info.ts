import { closeSync, fstatSync, openSync, readSync } from "node:fs";

/**
 * The update information an AppImage carries (AppImage specification, draft.md, "Update information"): type 2
 * in the ELF section `.upd_info`, type 1 in the ISO 9660 volume descriptor at offset 33651. Only bytes are
 * read; the file is never run.
 */

const MAX_SECTION = 64 * 1024;
const ISO_OFFSET = 33651;

type Reader = { size: number; read: (position: number, length: number) => Uint8Array };

function withFile<T>(file: string, use: (reader: Reader) => T): T | undefined {
  const fd = (() => {
    try {
      return openSync(file, "r");
    } catch {
      return undefined;
    }
  })();
  if (fd === undefined) return undefined;
  try {
    const size = fstatSync(fd).size;
    const read = (position: number, length: number) => {
      const buffer = new Uint8Array(Math.max(0, Math.min(length, size - position)));
      readSync(fd, buffer, 0, buffer.length, position);
      return buffer;
    };
    return use({ size, read });
  } catch {
    return undefined;
  } finally {
    closeSync(fd);
  }
}

const text = (bytes: Uint8Array) => {
  const end = bytes.indexOf(0);
  return new TextDecoder().decode(end === -1 ? bytes : bytes.subarray(0, end)).trim();
};

/** The data of a named section of an ELF file, 32 or 64 bit, either byte order */
export function elfSection({ size, read }: Reader, name: string): Uint8Array | undefined {
  const head = read(0, 64);
  if (head[0] !== 0x7f || head[1] !== 0x45 || head[2] !== 0x4c || head[3] !== 0x46) return undefined;
  const wide = head[4] === 2;
  const little = head[5] !== 2;
  const view = new DataView(head.buffer, head.byteOffset, head.byteLength);
  const word = (at: number, bytes: Uint8Array = head) =>
    new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength).getUint32(at, little);
  const address = (at: number, bytes: Uint8Array = head) =>
    wide
      ? Number(new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength).getBigUint64(at, little))
      : word(at, bytes);
  const shoff = address(wide ? 0x28 : 0x20);
  const entsize = view.getUint16(wide ? 0x3a : 0x2e, little);
  const count = view.getUint16(wide ? 0x3c : 0x30, little);
  const names = view.getUint16(wide ? 0x3e : 0x32, little);
  if (count === 0 || count > 4096 || names >= count || shoff + count * entsize > size) return undefined;
  const table = read(shoff, count * entsize);
  const section = (index: number) => {
    const entry = table.subarray(index * entsize, (index + 1) * entsize);
    return {
      name: word(0, entry),
      offset: address(wide ? 0x18 : 0x10, entry),
      size: address(wide ? 0x20 : 0x14, entry),
    };
  };
  const strings = section(names);
  if (strings.size > MAX_SECTION) return undefined;
  const stringData = read(strings.offset, strings.size);
  const nameOf = (offset: number) => text(stringData.subarray(offset));
  const found = Array.from({ length: count }, (_, index) => section(index)).find(
    (candidate) => nameOf(candidate.name) === name && candidate.size <= MAX_SECTION,
  );
  return found ? read(found.offset, found.size) : undefined;
}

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
