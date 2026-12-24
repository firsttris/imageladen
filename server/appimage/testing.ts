import { createHash } from "node:crypto";
import { mkdirSync, symlinkSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";

/**
 * What the images in `fixtures/` hold, made with squashfs-tools 4.6.1 for each compression:
 *
 *   bun -e 'import { writeTree } from "./server/appimage/testing.ts"; writeTree("tree")'
 *   mksquashfs tree server/appimage/fixtures/zstd.squashfs -comp zstd -b 4096 -all-root -all-time 0 -mkfs-time 0 -no-xattrs
 *
 * With blocks of 4 KB the icon fills several of them and a fragment, the noise is stored as it is, and the many
 * folders of the theme spread over several metadata blocks.
 */

const lines = Array.from({ length: 1200 }, (_, index) => `<path d="M${index} ${index * 7}"/>`);
export const ICON = `<svg xmlns="http://www.w3.org/2000/svg">\n${lines.join("\n")}\n</svg>\n`;
export const ENTRY = "[Desktop Entry]\nType=Application\nName=Barkasse\nIcon=barkasse\nExec=barkasse\n";
export const HOLE = new Uint8Array(3 * 4096);
/** Bytes that do not compress: each hash of the one before */
export const NOISE = Buffer.concat(
  Array.from({ length: 300 }, (_, index) => createHash("sha256").update(`noise ${index}`).digest()),
);
/** Enough names for a folder of more than one metadata block */
export const MANY = Array.from(
  { length: 700 },
  (_, index) => `usr/share/many/a-file-with-a-long-name-${index}`,
);

export const FILES: Record<string, string | Uint8Array> = {
  "usr/share/applications/barkasse.desktop": ENTRY,
  "usr/share/icons/hicolor/scalable/apps/barkasse.svg": ICON,
  "usr/lib/noise.bin": NOISE,
  "usr/lib/hole.bin": HOLE,
  "usr/lib/empty": "",
  ...Object.fromEntries(MANY.map((path) => [path, path])),
};

export const LINKS: Record<string, string> = {
  "barkasse.desktop": "usr/share/applications/barkasse.desktop",
  ".DirIcon": "/home/build/barkasse.svg",
  "usr/libs": "../usr/lib",
  "usr/lib/circle": "circle",
  "usr/lib/outside": "../../../etc/passwd",
};

export function writeTree(root: string): void {
  for (const [path, data] of Object.entries(FILES)) {
    mkdirSync(dirname(join(root, path)), { recursive: true });
    writeFileSync(join(root, path), data);
  }
  for (const [path, target] of Object.entries(LINKS)) symlinkSync(target, join(root, path));
}

/**
 * A minimal ELF64 file shaped like a type 2 AppImage (`AI\x02` at offset 8) with the given update information in
 * its `.upd_info` section, padded with zeros as appimagetool does. It does not run; extraction fails on it.
 */
export function elfAppImage(updateInfo: string, padding = 1024): Uint8Array {
  const names = new TextEncoder().encode("\0.shstrtab\0.upd_info\0");
  const info = new Uint8Array(padding);
  info.set(new TextEncoder().encode(updateInfo));
  const namesAt = 64;
  const infoAt = namesAt + names.length;
  const tableAt = infoAt + info.length;
  const bytes = new Uint8Array(tableAt + 3 * 64);
  const view = new DataView(bytes.buffer);
  bytes.set([0x7f, 0x45, 0x4c, 0x46, 2, 1, 1, 0, 0x41, 0x49, 0x02]);
  view.setBigUint64(0x28, BigInt(tableAt), true);
  view.setUint16(0x3a, 64, true);
  view.setUint16(0x3c, 3, true);
  view.setUint16(0x3e, 1, true);
  bytes.set(names, namesAt);
  bytes.set(info, infoAt);
  const section = (index: number, name: number, offset: number, size: number) => {
    const at = tableAt + index * 64;
    view.setUint32(at, name, true);
    view.setBigUint64(at + 0x18, BigInt(offset), true);
    view.setBigUint64(at + 0x20, BigInt(size), true);
  };
  section(1, 1, namesAt, names.length);
  section(2, 11, infoAt, info.length);
  return bytes;
}

/** A type 2 AppImage with an image behind its program; it cannot run */
export const appImageWith = (image: Uint8Array): Uint8Array => Buffer.concat([elfAppImage(""), image]);
