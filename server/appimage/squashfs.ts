import { spawnSync } from "node:child_process";
import { inflateSync, zstdDecompressSync } from "node:zlib";
import { elfEnd, type Reader, withFile } from "./elf.ts";

/**
 * Reads single files out of the SquashFS image of a type 2 AppImage, so that nothing of it has to run. The format
 * is that of the kernel (`fs/squashfs/squashfs_fs.h`, version 4.0, little endian). Whatever does not fit it throws,
 * which `withFile` turns into undefined.
 */

const SUPERBLOCK = 96;
const METADATA_SIZE = 8192;
const MAX_BLOCK = 1024 * 1024;
/** Larger than any icon or desktop file; keeps a forged size from filling the memory */
const MAX_FILE = 16 * 1024 * 1024;
/** Some ten thousand names */
const MAX_DIRECTORY = 1024 * 1024;
/** As long as a path can be on Linux (PATH_MAX) */
const MAX_TARGET = 4096;
const MAX_HOPS = 16;
/** Reading blocks the service, so a forged image may not keep it busy; a real one takes some milliseconds */
const MAX_MS = 3000;
const NO_FRAGMENT = 0xffffffff;

const viewOf = (bytes: Uint8Array) => new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);

type Decompress = (data: Uint8Array, limit: number, timeout: number) => Uint8Array;

/** Bun has no decoder for xz, which electron-builder used for years; the program is on every distribution */
const xz: Decompress = (data, limit, timeout) => {
  const { status, stdout } = spawnSync("xz", ["--decompress", "--stdout"], {
    input: data,
    maxBuffer: limit,
    timeout,
    killSignal: "SIGKILL",
  });
  if (status !== 0) throw new Error("xz could not read a block");
  return stdout;
};

/** By the number in the superblock; lzma, lzo and lz4 are not read */
const DECOMPRESS: Record<number, Decompress> = {
  1: (data, limit) => inflateSync(data, { maxOutputLength: limit }),
  4: xz,
  6: (data, limit) => zstdDecompressSync(data, { maxOutputLength: limit }),
};

/** `hsqs` */
const MAGIC = 0x73717368;

type Image = {
  blockSize: number;
  fragments: number;
  inodes: number;
  directories: number;
  root: Position;
  read: Reader["read"];
  /** Throws once the time for this image is used up */
  decompress: (data: Uint8Array, limit: number) => Uint8Array;
  tick: () => number;
};

/** A place in a table of metadata blocks: where the block starts in the table and the offset once unpacked */
type Position = { block: number; offset: number };

function openImage(reader: Reader, start: number, maxMs: number): Image {
  const deadline = performance.now() + maxMs;
  const tick = () => {
    const left = deadline - performance.now();
    if (left <= 0) throw new Error("this image takes too long to read");
    return left;
  };
  const head = viewOf(reader.read(start, SUPERBLOCK));
  const blockSize = head.getUint32(12, true);
  const decompress = DECOMPRESS[head.getUint16(20, true)];
  if (head.getUint32(0, true) !== MAGIC || head.getUint16(28, true) !== 4) throw new Error("no SquashFS");
  if (!decompress) throw new Error("unknown compression");
  if (blockSize < 4096 || blockSize > MAX_BLOCK || blockSize !== 2 ** head.getUint16(22, true))
    throw new Error("bad block size");
  const root = head.getBigUint64(32, true);
  const table = (at: number) => Number(head.getBigUint64(at, true));
  return {
    blockSize,
    root: { block: Number(root >> 16n), offset: Number(root & 0xffffn) },
    inodes: table(64),
    directories: table(72),
    fragments: table(80),
    read: (position, length) => {
      const bytes = reader.read(start + position, length);
      if (bytes.length !== length) throw new Error("the image ends early");
      return bytes;
    },
    decompress: (data, limit) => decompress(data, limit, Math.ceil(tick())),
    tick,
  };
}

/** One metadata block and where the next one starts */
function metadataBlock(image: Image, at: number) {
  const header = viewOf(image.read(at, 2)).getUint16(0, true);
  const size = header & 0x7fff;
  const raw = image.read(at + 2, size);
  return { data: header & 0x8000 ? raw : image.decompress(raw, METADATA_SIZE), next: at + 2 + size };
}

type Table = (from: Position, length: number) => Uint8Array;

/** Reads a table across its blocks; each is unpacked once, as neighbours share them */
function tableAt(image: Image, start: number): Table {
  const blocks = new Map<number, ReturnType<typeof metadataBlock>>();
  const blockAt = (at: number) => {
    const block = blocks.get(at) ?? metadataBlock(image, at);
    blocks.set(at, block);
    return block;
  };
  return (from, length) => {
    if (length > MAX_FILE) throw new Error("too large");
    const out = new Uint8Array(length);
    // let: walks on block by block until the length is filled
    let filled = 0;
    // let: the block it is at
    let at = start + from.block;
    // let: only the first block is entered in its middle
    let offset = from.offset;
    while (filled < length) {
      const { data, next } = blockAt(at);
      const part = data.subarray(offset, offset + length - filled);
      if (part.length === 0) throw new Error("a table ends early");
      out.set(part, filled);
      filled += part.length;
      at = next;
      offset = 0;
    }
    return out;
  };
}

type Inode =
  | { kind: "directory"; list: Position; size: number }
  | { kind: "file"; start: number; size: number; fragment: number; offset: number; blocks: Uint32Array }
  | { kind: "link"; target: string }
  | { kind: "other" };

/** The sizes behind a file's inode: one per full block, and one more for the rest unless a fragment holds it */
function blockSizes(image: Image, inodes: Table, at: Position, head: number, size: number, fragment: number) {
  if (size > MAX_FILE) throw new Error("too large");
  const full = size / image.blockSize;
  const count = fragment === NO_FRAGMENT ? Math.ceil(full) : Math.floor(full);
  const view = viewOf(inodes(at, head + count * 4).subarray(head));
  return Uint32Array.from({ length: count }, (_, index) => view.getUint32(index * 4, true));
}

/** Types 1 to 3 are a directory, a file and a link; 8 to 10 the same with more fields */
function readInode(image: Image, inodes: Table, at: Position): Inode {
  const type = viewOf(inodes(at, 2)).getUint16(0, true);
  const fields = (length: number) => viewOf(inodes(at, length));
  switch (type) {
    case 1: {
      const view = fields(32);
      const list = { block: view.getUint32(16, true), offset: view.getUint16(26, true) };
      return { kind: "directory", list, size: view.getUint16(24, true) };
    }
    case 8: {
      const view = fields(40);
      const list = { block: view.getUint32(24, true), offset: view.getUint16(34, true) };
      return { kind: "directory", list, size: view.getUint32(20, true) };
    }
    case 2: {
      const view = fields(32);
      const [start, fragment] = [view.getUint32(16, true), view.getUint32(20, true)];
      const [offset, size] = [view.getUint32(24, true), view.getUint32(28, true)];
      const blocks = blockSizes(image, inodes, at, 32, size, fragment);
      return { kind: "file", start, size, fragment, offset, blocks };
    }
    case 9: {
      const view = fields(56);
      const [start, size] = [Number(view.getBigUint64(16, true)), Number(view.getBigUint64(24, true))];
      const [fragment, offset] = [view.getUint32(44, true), view.getUint32(48, true)];
      const blocks = blockSizes(image, inodes, at, 56, size, fragment);
      return { kind: "file", start, size, fragment, offset, blocks };
    }
    case 3:
    case 10: {
      const length = fields(24).getUint32(20, true);
      if (length > MAX_TARGET) throw new Error("bad link");
      return { kind: "link", target: new TextDecoder().decode(inodes(at, 24 + length).subarray(24)) };
    }
    default:
      return { kind: "other" };
  }
}

/** The names in a directory, with where their inodes are */
function listDirectory(directories: Table, { list, size }: { list: Position; size: number }) {
  const entries = new Map<string, Position>();
  // The stored size counts `.` and `..`, which are not in the list, as three bytes
  if (size <= 3) return entries;
  if (size > MAX_DIRECTORY) throw new Error("too large");
  const bytes = directories(list, size - 3);
  const view = viewOf(bytes);
  // let: walks through runs of entries, each with a header naming the block their inodes share
  let at = 0;
  while (at < bytes.length) {
    const count = view.getUint32(at, true) + 1;
    const block = view.getUint32(at + 4, true);
    at += 12;
    for (const _ of Array(Math.min(count, 256))) {
      const length = view.getUint16(at + 6, true) + 1;
      const name = new TextDecoder().decode(bytes.subarray(at + 8, at + 8 + length));
      entries.set(name, { block, offset: view.getUint16(at, true) });
      at += 8 + length;
    }
  }
  return entries;
}

/** Bit 24 of a data block's size says that it is stored as it is; a size of zero is a hole */
function dataBlock(image: Image, at: number, size: number, length: number): Uint8Array {
  const stored = size & 0xffffff;
  if (stored === 0) return new Uint8Array(length);
  if (stored > MAX_BLOCK) throw new Error("bad block");
  const raw = image.read(at, stored);
  return size & 0x1000000 ? raw : image.decompress(raw, image.blockSize);
}

/** The block that holds the ends of several files */
function readFragment(image: Image, index: number): Uint8Array {
  const perBlock = METADATA_SIZE / 16;
  const pointer = image.read(image.fragments + Math.floor(index / perBlock) * 8, 8);
  const { data } = metadataBlock(image, Number(viewOf(pointer).getBigUint64(0, true)));
  const entry = viewOf(data.subarray((index % perBlock) * 16));
  return dataBlock(image, Number(entry.getBigUint64(0, true)), entry.getUint32(8, true), image.blockSize);
}

type Fragment = (index: number) => Uint8Array;

/** Keeps the last block: small files that lie side by side share it */
function fragmentsOf(image: Image): Fragment {
  const last: { index?: number; data: Uint8Array } = { data: new Uint8Array() };
  return (index) => {
    if (last.index !== index) Object.assign(last, { data: readFragment(image, index), index });
    return last.data;
  };
}

function fileData(image: Image, fragment: Fragment, file: Extract<Inode, { kind: "file" }>): Uint8Array {
  const out = new Uint8Array(file.size);
  // let: each block lies behind the one before
  let at = file.start;
  file.blocks.forEach((size, index) => {
    image.tick();
    const from = index * image.blockSize;
    const length = Math.min(image.blockSize, file.size - from);
    const data = dataBlock(image, at, size, length);
    if (data.length !== length) throw new Error("bad block");
    out.set(data, from);
    at += size & 0xffffff;
  });
  const rest = file.blocks.length * image.blockSize;
  if (rest < file.size) {
    const tail = fragment(file.fragment).subarray(file.offset, file.offset + file.size - rest);
    if (tail.length !== file.size - rest) throw new Error("bad fragment");
    out.set(tail, rest);
  }
  return out;
}

/** The files of an image by their path from its root */
export type Files = {
  /** The names in the root */
  names: string[];
  /** A file's data, links followed as long as they stay inside the image; undefined when there is none */
  file: (path: string) => Uint8Array | undefined;
};

/**
 * Whether the end of the file is missing: the image says how long it is (`bytes_used` in the superblock). False for
 * a file that holds no SquashFS, or is cut so short that nothing says what it is
 */
export const isCutOff = (file: string): boolean =>
  withFile(file, (reader) => {
    const start = elfEnd(reader);
    if (start === undefined) return false;
    const head = viewOf(reader.read(start, SUPERBLOCK));
    return head.getUint32(0, true) === MAGIC && start + Number(head.getBigUint64(40, true)) > reader.size;
  }) ?? false;

/** `start` is where the image begins in the file (`elfEnd`) */
export function openSquashfs(reader: Reader, start: number, maxMs = MAX_MS): Files {
  const image = openImage(reader, start, maxMs);
  const inodes = tableAt(image, image.inodes);
  const directories = tableAt(image, image.directories);
  const fragment = fragmentsOf(image);
  // A folder is listed once: paths and links lead through the same ones again and again
  const listed = new Map<string, Map<string, Position>>();
  const childrenOf = (at: Position) => {
    const key = `${at.block}:${at.offset}`;
    const known = listed.get(key);
    if (known) return known;
    const inode = readInode(image, inodes, at);
    const children =
      inode.kind === "directory" ? listDirectory(directories, inode) : new Map<string, Position>();
    listed.set(key, children);
    return children;
  };
  /** Goes down `path` from the folders already entered; `hops` counts links, so a circle ends */
  const find = (entered: Position[], path: string[], hops: number): Inode | undefined => {
    image.tick();
    const here = entered.at(-1) ?? image.root;
    const [name, ...rest] = path;
    if (name === undefined) return readInode(image, inodes, here);
    if (name === "" || name === ".") return find(entered, rest, hops);
    if (name === "..") return entered.length > 1 ? find(entered.slice(0, -1), rest, hops) : undefined;
    const next = childrenOf(here).get(name);
    if (!next) return undefined;
    const inode = readInode(image, inodes, next);
    if (inode.kind !== "link") return rest.length === 0 ? inode : find([...entered, next], rest, hops);
    // An absolute target names the build machine, as linuxdeploy's `.DirIcon` can
    if (hops === 0 || inode.target.startsWith("/")) return undefined;
    return find(entered, [...inode.target.split("/"), ...rest], hops - 1);
  };
  return {
    names: [...childrenOf(image.root).keys()],
    file: (path) => {
      const inode = find([image.root], path.split("/"), MAX_HOPS);
      return inode?.kind === "file" ? fileData(image, fragment, inode) : undefined;
    },
  };
}
