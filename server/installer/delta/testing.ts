import { createHash } from "node:crypto";

/** Bytes that look random but are the same on every run */
export const bytes = (seed: string, length: number): Uint8Array =>
  Buffer.concat(
    Array.from({ length: Math.ceil(length / 32) }, (_, index) =>
      createHash("sha256").update(`${seed} ${index}`).digest(),
    ),
  ).subarray(0, length);

const [START, MIDDLE, END] = [bytes("start", 200_000), bytes("middle", 150_001), bytes("end", 300_000)];
export const OLD = Buffer.concat([START, bytes("old", 5000), MIDDLE, END]);
/**
 * The same with another part in the middle and more at the end, so what stays moves by an odd number of bytes.
 * `fixtures/new.zsync` is its control file, made with zsyncmake 0.6.2:
 *
 *   bun -e 'import { NEW } from "./server/installer/delta/testing.ts"; await Bun.write("new", NEW)'
 *   zsyncmake -u new -o server/installer/delta/fixtures/new.zsync new
 */
export const NEW = Buffer.concat([
  START,
  bytes("new", 7777),
  MIDDLE,
  END,
  new Uint8Array(20_000),
  bytes("more", 9000),
]);
