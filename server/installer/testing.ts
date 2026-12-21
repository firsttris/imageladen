import { createHash } from "node:crypto";

/**
 * A stand-in AppImage for tests: a shell script that answers `--appimage-extract <pattern>` the way the AppImage
 * runtime does (files matching the pattern land in ./squashfs-root). The runtime matches with
 * `fnmatch(pattern, path, FNM_FILE_NAME | FNM_LEADING_DIR)` (AppImage/type2-runtime, `src/runtime/runtime.c`), so
 * `*` does not match `/`: here a match also needs as many `/` in the path as in the pattern. A link is extracted as
 * a link, without its target. Real AppImages need FUSE or a built runtime; the installer only relies on this.
 */
export type FakeAppImage = { files: Record<string, string | Uint8Array>; links?: Record<string, string> };

const b64 = (data: string | Uint8Array) => Buffer.from(data).toString("base64");

export function fakeAppImage({ files, links = {} }: FakeAppImage): Uint8Array {
  const put = Object.entries(files).map(([path, data]) => `  put '${path}' '${b64(data)}'`);
  const link = Object.entries(links).map(([path, target]) => `  link '${path}' '${target}'`);
  return new TextEncoder().encode(`#!/bin/sh
if [ "$1" = "--appimage-extract" ]; then
  pattern="$2"
  slashes() { printf '%s' "$1" | tr -cd / | wc -c; }
  matches() { [ -z "$pattern" ] && return 0; case "$1" in $pattern) [ "$(slashes "$1")" -eq "$(slashes "$pattern")" ];; *) false;; esac; }
  put() { if matches "$1"; then mkdir -p "squashfs-root/$(dirname "$1")"; printf '%s' "$2" | base64 -d > "squashfs-root/$1"; fi; }
  link() { if matches "$1"; then mkdir -p "squashfs-root/$(dirname "$1")"; ln -sf "$2" "squashfs-root/$1"; fi; }
${[...put, ...link].join("\n")}
  exit 0
fi
echo "started with $*"
`);
}

/** The header of a square PNG of the given size; enough for the installer, which reads only the header */
export function pngHeader(size: number): Uint8Array {
  const bytes = new Uint8Array(33);
  bytes.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13, 0x49, 0x48, 0x44, 0x52]);
  const view = new DataView(bytes.buffer);
  view.setUint32(16, size);
  view.setUint32(20, size);
  bytes.set([8, 6, 0, 0, 0], 24);
  return bytes;
}

export const sha256Of = (data: Uint8Array) => `sha256:${createHash("sha256").update(data).digest("hex")}`;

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
