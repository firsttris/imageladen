/**
 * The control file of zsync 0.6 (`<name>.AppImage.zsync` beside the AppImage in a release): lines of text, an empty
 * line, then for each block of the new file a rolling sum and the start of its MD4 (zsync, `libzsync/zsync.c`,
 * `zsync_begin` and `zsync_read_blocksums`).
 */
export type Control = {
  blockSize: number;
  /** Length of the new file */
  length: number;
  /** How many blocks in a row have to fit before one counts, as the sums are cut short */
  inARow: 1 | 2;
  /** The bytes kept of each rolling sum, as a mask on its 32 bits */
  mask: number;
  sums: Uint32Array;
  /** The MD4 of all blocks one after the other, each cut to `hashLength` */
  hashes: Uint8Array;
  hashLength: number;
};

/** zsyncmake takes 2048 or 4096 by itself; smaller blocks only make the table larger than it is worth */
const MIN_BLOCK = 512;
const MAX_BLOCK = 64 * 1024;

/** The largest control file for a new file of this length: 20 bytes for each of the smallest usual blocks, and the text */
export const maxControlSize = (length: number) => Math.ceil(length / 2048) * 20 + 16 * 1024;

/** The control file, or undefined when it is none we can use (such as one for a compressed file) */
export function parseControl(data: Uint8Array): Control | undefined {
  const end = Buffer.from(data.buffer, data.byteOffset, data.byteLength).indexOf("\n\n");
  if (end === -1) return undefined;
  const fields = new Map(
    new TextDecoder()
      .decode(data.subarray(0, end))
      .split("\n")
      .map((line) => {
        const at = line.indexOf(":");
        return [line.slice(0, at).toLowerCase(), line.slice(at + 1).trim()] as const;
      }),
  );
  if (!fields.has("zsync") || fields.has("z-url") || fields.has("z-map2")) return undefined;
  const blockSize = Number(fields.get("blocksize"));
  const length = Number(fields.get("length"));
  const [inARow = 1, sumLength = 4, hashLength = 16] = (fields.get("hash-lengths") ?? "1,4,16")
    .split(",")
    .map(Number);
  const powerOfTwo =
    Number.isInteger(blockSize) && blockSize >= MIN_BLOCK && (blockSize & (blockSize - 1)) === 0;
  if (!powerOfTwo || blockSize > MAX_BLOCK || !Number.isSafeInteger(length) || length <= 0) return undefined;
  if (inARow !== 1 && inARow !== 2) return undefined;
  if (!(sumLength >= 1 && sumLength <= 4 && hashLength >= 3 && hashLength <= 16)) return undefined;
  const count = Math.ceil(length / blockSize);
  const size = sumLength + hashLength;
  const table = data.subarray(end + 2);
  if (table.length !== count * size) return undefined;
  const hashes = new Uint8Array(count * hashLength);
  const sums = Uint32Array.from({ length: count }, (_, block) => {
    const entry = table.subarray(block * size, (block + 1) * size);
    hashes.set(entry.subarray(sumLength), block * hashLength);
    // The last bytes of the sum, high byte first
    return entry.subarray(0, sumLength).reduce((sum, byte) => sum * 256 + byte, 0);
  });
  const mask = sumLength === 4 ? 0xffffffff : 2 ** (8 * sumLength) - 1;
  return { blockSize, length, inARow, mask, sums, hashes, hashLength };
}
