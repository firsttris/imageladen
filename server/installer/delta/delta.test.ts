import { mkdtempSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { sha256Of } from "../testing.ts";
import { parseControl } from "./control.ts";
import { type DeltaOptions, deltaDownload, missingRanges } from "./index.ts";
import { findBlocks } from "./match.ts";
import { bytes, NEW, OLD } from "./testing.ts";

const CONTROL = new Uint8Array(readFileSync(join(import.meta.dirname, "fixtures", "new.zsync")));

/** A server with the new file and its control file; `answer` stands in for the ranges of the file */
function setup(answer?: (from: number, to: number) => Response, old: Uint8Array = OLD) {
  const folder = mkdtempSync(join(tmpdir(), "imageladen-delta-"));
  writeFileSync(join(folder, "old"), old);
  const asked: number[] = [];
  const fetcher = async (url: string, init?: RequestInit) => {
    if (url.endsWith(".zsync")) return new Response(CONTROL);
    const range = new Headers(init?.headers).get("range") ?? "";
    const [from, last] = range.replace("bytes=", "").split("-").map(Number) as [number, number];
    asked.push(last + 1 - from);
    return answer?.(from, last + 1) ?? new Response(NEW.subarray(from, last + 1), { status: 206 });
  };
  const options: DeltaOptions = {
    old: join(folder, "old"),
    url: "https://example.org/new",
    controlUrl: "https://example.org/new.zsync",
    file: join(folder, "new"),
    part: join(folder, ".app.delta"),
    size: NEW.length,
    digest: sha256Of(NEW),
    fetcher,
  };
  return { options, asked, left: () => readdirSync(folder).toSorted() };
}

const sum = (numbers: number[]) => numbers.reduce((total, number) => total + number, 0);

describe("deltaDownload", () => {
  it("puts the new file together and downloads only what the old one lacks", async () => {
    const { options, asked, left } = setup();
    const progress: [number, number][] = [];
    const onProgress = (received: number, total: number) => progress.push([received, total]);
    expect(await deltaDownload({ ...options, onProgress })).toEqual({
      digest: options.digest,
      size: NEW.length,
    });
    expect(NEW.equals(readFileSync(options.file))).toBe(true);
    expect(sum(asked)).toBeLessThan(80_000);
    expect(progress.at(-1)).toEqual([sum(asked), sum(asked)]);
    expect(left()).toEqual(["new", "old"]);
  });

  it.each([
    ["a server that sends the whole file", () => new Response(NEW)],
    ["an answer that ends early", () => new Response(NEW.subarray(0, 10), { status: 206 })],
    ["an answer that is too long", () => new Response(NEW, { status: 206 })],
    [
      "wrong bytes",
      (from: number, to: number) => new Response(new Uint8Array(to - from).fill(7), { status: 206 }),
    ],
  ])("gives up on %s and leaves nothing behind", async (_, answer) => {
    const { options, left } = setup(answer);
    expect(await deltaDownload(options)).toBeUndefined();
    expect(left()).toEqual(["old"]);
  });

  it("asks for nothing when the old file has too little of the new one, or is gone", async () => {
    const other = setup(undefined, bytes("another app", 500_000));
    expect(await deltaDownload(other.options)).toBeUndefined();
    expect(other.asked).toEqual([]);
    const { options, asked } = setup();
    expect(await deltaDownload({ ...options, old: "/nope" })).toBeUndefined();
    expect(asked).toEqual([]);
  });

  it("stops when it is cancelled", async () => {
    const { options, asked } = setup();
    expect(await deltaDownload({ ...options, signal: AbortSignal.abort() })).toBeUndefined();
    expect(asked).toEqual([]);
  });
});

describe("the control file", () => {
  it("is refused when it is cut off, no zsync file, or for a compressed file", () => {
    expect(parseControl(CONTROL)?.length).toBe(NEW.length);
    const text = Buffer.from(CONTROL).toString("latin1");
    const changed = [
      text.slice(0, -1),
      text.replace("zsync:", "other:"),
      text.replace("URL:", "Z-URL:"),
      text.replace("Blocksize: 2048", "Blocksize: 2047"),
      text.replace(/Length: \d+/, "Length: -1"),
      "no control file",
    ];
    for (const item of changed) expect(parseControl(Buffer.from(item, "latin1"))).toBeUndefined();
  });

  it("is not searched for ever: not in a run of equal bytes, nor when all blocks share their sums", async () => {
    const control = parseControl(CONTROL);
    if (!control) throw new Error("no control file");
    const zeros = new Uint8Array(2_000_000);
    const old = { size: zeros.length, read: (at: number, length: number) => zeros.subarray(at, at + length) };
    // The new file has zeros of its own near the end; the run in the old one is a hundred times as long
    expect((await findBlocks(control, old))?.filter((at) => at !== -1).length).toBeGreaterThan(5);
    const count = 10_000;
    const hashes = new Uint8Array(count * control.hashLength).fill(1);
    const same = { ...control, sums: new Uint32Array(count), hashes };
    await expect(findBlocks(same, old)).rejects.toThrow("same sums");
  });

  it("ends the search when the old file gets shorter meanwhile", async () => {
    const control = parseControl(CONTROL);
    if (!control) throw new Error("no control file");
    expect(await findBlocks(control, { size: 5_000_000, read: () => new Uint8Array(10) })).toBeDefined();
  });

  it("gives the ranges to download, short gaps closed and the last one cut to the length", async () => {
    const control = parseControl(CONTROL);
    if (!control) throw new Error("no control file");
    const found = Float64Array.from([0, -1, 4096, -1, 0, 0, 0, -1]);
    const shape = { ...control, blockSize: 10, length: 75 };
    expect(missingRanges(found, shape, 10)).toEqual([
      { from: 10, to: 40 },
      { from: 70, to: 75 },
    ]);
    const old = { size: OLD.length, read: (at: number, length: number) => OLD.subarray(at, at + length) };
    const blocks = await findBlocks(control, old);
    expect(blocks?.[0]).toBe(0);
    // Behind the changed part everything lies 2,777 bytes earlier in the old file
    expect(blocks?.[200]).toBe(200 * control.blockSize - 2777);
  });
});
