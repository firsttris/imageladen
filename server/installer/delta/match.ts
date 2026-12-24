import type { Control } from "./control.ts";

/** Finds blocks of the new file in the old one, at any offset, with zsync's rolling sum (`librcksum/rsum.c`) */

const FILTER_BITS = 22;
/** Read at a time; between two pieces the service gets to answer others */
const PIECE = 1024 * 1024;

/** Spreads the sums of one or two blocks over 32 bits; for a plain lookup, not for safety */
const keyOf = (first: number, second: number) =>
  (Math.imul(first, 0x9e3779b1) ^ Math.imul(second, 0x85ebca6b)) >>> 0;

/** Where each block of the new file may be looked up by the key of its sums */
function lookupOf({ sums, inARow }: Control) {
  const blocks = new Map<number, number[]>();
  const filter = new Uint8Array(1 << (FILTER_BITS - 3));
  const last = sums.length - (inARow - 1);
  for (const [block, sum] of sums.subarray(0, last).entries()) {
    const key = keyOf(sum, inARow === 2 ? (sums[block + 1] ?? 0) : 0);
    const known = blocks.get(key);
    if (known) known.push(block);
    else blocks.set(key, [block]);
    const bit = key >>> (32 - FILTER_BITS);
    filter[bit >> 3] = (filter[bit >> 3] ?? 0) | (1 << (bit & 7));
  }
  return { blocks, filter };
}

type Sum = { a: number; b: number };

const sumOf = (data: Uint8Array, from: number, size: number): Sum => {
  // let: a running sum over every byte of a large file
  let a = 0;
  // let: the same, each byte weighed by its place
  let b = 0;
  // let: the counter of that loop
  for (let at = 0; at < size; at++) {
    const byte = data[from + at] ?? 0;
    a += byte;
    b += (size - at) * byte;
  }
  return { a: a & 0xffff, b: b & 0xffff };
};

export type Source = { size: number; read: (position: number, length: number) => Uint8Array };

/** A control file whose blocks share their sums, by accident or on purpose, would keep the service busy for hours */
const COMPARISONS_PER_BLOCK = 16;
const COMPARISONS_AT_LEAST = 100_000;

type Verify = (key: number, data: Uint8Array, at: number, position: number) => boolean;

const md4 = (data: Uint8Array) => new Bun.CryptoHasher("md4").update(data).digest();

/**
 * Compares the MD4 of what lies at a place with that of the blocks the key stands for, and notes those that fit;
 * throws when that takes more comparisons than a sensible control file needs
 */
function verifierOf(control: Control, blocks: Map<number, number[]>, found: Float64Array): Verify {
  const { blockSize, inARow, hashes, hashLength } = control;
  const isBlock = (hash: Uint8Array, block: number) => {
    const start = block * hashLength;
    return Buffer.compare(hash.subarray(0, hashLength), hashes.subarray(start, start + hashLength)) === 0;
  };
  const budget = { left: COMPARISONS_AT_LEAST + COMPARISONS_PER_BLOCK * control.sums.length };
  return (key, data, at, position) => {
    const candidates = blocks.get(key);
    if (!candidates) return false;
    // The MD4s themselves cost about as much as eight comparisons
    budget.left -= candidates.length + 8;
    if (budget.left < 0) throw new Error("too many blocks with the same sums");
    const first = md4(data.subarray(at, at + blockSize));
    const second = inARow === 2 ? md4(data.subarray(at + blockSize, at + 2 * blockSize)) : undefined;
    const fits = (block: number) => isBlock(first, block) && (!second || isBlock(second, block + 1));
    const { fitting = [], left = [] } = Object.groupBy(candidates, (block) =>
      fits(block) ? "fitting" : "left",
    );
    for (const block of fitting) {
      found[block] = position;
      if (second) found[block + 1] = position + blockSize;
    }
    // Found once is enough: long runs of equal blocks would be gone through again and again
    if (left.length === 0) blocks.delete(key);
    else if (fitting.length > 0) blocks.set(key, left);
    return fitting.length > 0;
  };
}

/** Goes through a piece of the old file; its last blocks are only looked into, not started from. Answers how far it got */
function search(
  control: Control,
  filter: Uint8Array,
  verify: Verify,
  data: Uint8Array,
  base: number,
): number {
  const { blockSize, inARow, mask } = control;
  const span = blockSize * inARow;
  const end = data.length - span;
  // let: the window moves on by a byte, or by a block after a match
  let start = 0;
  while (start <= end) {
    // let: the sum of the window, rolled on byte by byte
    let { a, b } = sumOf(data, start, blockSize);
    const next = inARow === 2 ? sumOf(data, start + blockSize, blockSize) : { a: 0, b: 0 };
    while (start <= end) {
      const key = keyOf(((a << 16) | b) & mask, ((next.a << 16) | next.b) & mask);
      const bit = key >>> (32 - FILTER_BITS);
      if (((filter[bit >> 3] ?? 0) & (1 << (bit & 7))) !== 0 && verify(key, data, start, base + start)) {
        // The sums start anew behind the block
        start += blockSize;
        break;
      }
      const out = data[start] ?? 0;
      const middle = data[start + blockSize] ?? 0;
      a = (a + middle - out) & 0xffff;
      b = (b + a - out * blockSize) & 0xffff;
      if (inARow === 2) {
        next.a = (next.a + (data[start + span] ?? 0) - middle) & 0xffff;
        next.b = (next.b + next.a - middle * blockSize) & 0xffff;
      }
      start++;
    }
  }
  return start;
}

/** For each block of the new file where it lies in the old one, or -1; undefined when `signal` ended the search */
export async function findBlocks(
  control: Control,
  old: Source,
  signal?: AbortSignal,
): Promise<Float64Array | undefined> {
  const { blocks, filter } = lookupOf(control);
  const found = new Float64Array(control.sums.length).fill(-1);
  const verify = verifierOf(control, blocks, found);
  const span = control.blockSize * control.inARow;
  // let: where in the old file the search goes on
  let position = 0;
  while (position + span <= old.size) {
    if (signal?.aborted) return undefined;
    const data = old.read(position, PIECE + span);
    // Something shortened the file meanwhile
    if (data.length < span) break;
    position += search(control, filter, verify, data, position);
    await new Promise((resolve) => setImmediate(resolve));
  }
  return found;
}
