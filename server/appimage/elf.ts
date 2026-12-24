import { closeSync, fstatSync, openSync, readSync } from "node:fs";

/** Reading an AppImage as bytes: it is an ELF program with its files behind it, and is never run for this */

export type Reader = { size: number; read: (position: number, length: number) => Uint8Array };

/** Opens a file for `use`; undefined when it cannot be opened or `use` fails on what it holds */
export function withFile<T>(file: string, use: (reader: Reader) => T): T | undefined {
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

const MAX_SECTION = 64 * 1024;

/** The text up to the first zero byte */
export const text = (bytes: Uint8Array) => {
  const end = bytes.indexOf(0);
  return new TextDecoder().decode(end === -1 ? bytes : bytes.subarray(0, end)).trim();
};

type Section = { name: number; offset: number; size: number };

/** The section headers of an ELF file, 32 or 64 bit, either byte order, and where their table ends */
function sectionTable({ size, read }: Reader) {
  const head = read(0, 64);
  if (head[0] !== 0x7f || head[1] !== 0x45 || head[2] !== 0x4c || head[3] !== 0x46) return undefined;
  const wide = head[4] === 2;
  const little = head[5] !== 2;
  const viewOf = (bytes: Uint8Array) => new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const view = viewOf(head);
  const address = (at: number, from: DataView = view) =>
    wide ? Number(from.getBigUint64(at, little)) : from.getUint32(at, little);
  const start = address(wide ? 0x28 : 0x20);
  const entrySize = view.getUint16(wide ? 0x3a : 0x2e, little);
  const count = view.getUint16(wide ? 0x3c : 0x30, little);
  const names = view.getUint16(wide ? 0x3e : 0x32, little);
  const end = start + count * entrySize;
  if (count === 0 || count > 4096 || names >= count || end > size) return undefined;
  const table = read(start, count * entrySize);
  const sections = Array.from({ length: count }, (_, index): Section => {
    const entry = viewOf(table.subarray(index * entrySize, (index + 1) * entrySize));
    return {
      name: entry.getUint32(0, little),
      offset: address(wide ? 0x18 : 0x10, entry),
      size: address(wide ? 0x20 : 0x14, entry),
    };
  });
  return { sections, names, end };
}

/** The data of a named section */
export function elfSection(reader: Reader, name: string): Uint8Array | undefined {
  const table = sectionTable(reader);
  const strings = table?.sections[table.names];
  if (!table || !strings || strings.size > MAX_SECTION) return undefined;
  const stringData = reader.read(strings.offset, strings.size);
  const found = table.sections.find(
    (section) => text(stringData.subarray(section.name)) === name && section.size <= MAX_SECTION,
  );
  return found ? reader.read(found.offset, found.size) : undefined;
}

/**
 * Where the program ends and the image begins, as the runtime finds it (`appimage_get_elf_size` in
 * AppImage/type2-runtime): behind the section table or the last section, whichever is later
 */
export function elfEnd(reader: Reader): number | undefined {
  const table = sectionTable(reader);
  const last = table?.sections.at(-1);
  return table && last ? Math.max(table.end, last.offset + last.size) : undefined;
}
