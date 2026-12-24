import { mkdtempSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { extract } from "../installer/extract.ts";
import { elfEnd, withFile } from "./elf.ts";
import { type Files, openSquashfs } from "./squashfs.ts";
import { appImageWith, ENTRY, FILES, ICON, MANY } from "./testing.ts";

const fixture = (name: string) => readFileSync(join(import.meta.dirname, "fixtures", `${name}.squashfs`));
const temp = () => mkdtempSync(join(tmpdir(), "imageladen-squashfs-"));

function fileWith(data: Uint8Array) {
  const file = join(temp(), "Barkasse.AppImage");
  writeFileSync(file, data);
  return file;
}

const inImage = <T>(file: string, use: (files: Files) => T) =>
  withFile(file, (reader) => use(openSquashfs(reader, elfEnd(reader) ?? 0)));

describe.each(["gzip", "xz", "zstd"])("a SquashFS image compressed with %s", (compression) => {
  const file = fileWith(appImageWith(fixture(compression)));

  it("gives every file as it was packed", () => {
    const same = inImage(file, (files) =>
      Object.entries(FILES).filter(
        ([path, data]) => !Buffer.from(files.file(path) ?? "missing").equals(Buffer.from(data)),
      ),
    );
    expect(same).toEqual([]);
    expect(MANY.length).toBeGreaterThan(256);
  });

  it("follows links inside the image only, and none in a circle", () => {
    const read = inImage(file, (files) =>
      ["barkasse.desktop", "usr/libs/empty", ".DirIcon", "usr/lib/circle", "usr/lib/outside", "nope"].map(
        (path) => files.file(path)?.length,
      ),
    );
    expect(read).toEqual([ENTRY.length, 0, undefined, undefined, undefined, undefined]);
  });

  it("gives the start menu entry and the icon without running or unpacking anything", async () => {
    const workDir = temp();
    const { desktop, icon } = await extract(file, workDir);
    expect(desktop).toBe(ENTRY);
    expect(icon?.kind).toBe("svg");
    expect(new TextDecoder().decode(icon?.data)).toBe(ICON);
    expect(readdirSync(workDir)).toEqual([]);
  });
});

describe("a file that is no image we can read", () => {
  it("is left to the runtime: an unknown compression, a cut off or a damaged image", () => {
    const whole = fixture("zstd");
    const damaged = Buffer.from(whole);
    damaged.fill(0xff, 96);
    const other = Buffer.from(whole);
    other.writeUInt16LE(5, 20);
    for (const image of [other, whole.subarray(0, whole.length / 2), damaged, Buffer.from("no image")])
      expect(inImage(fileWith(appImageWith(image)), (files) => files.names)).toBeUndefined();
  });

  it("does not take the memory a forged size asks for", () => {
    const image = Buffer.from(fixture("zstd"));
    image.writeUInt32LE(0x40000000, 12);
    expect(inImage(fileWith(appImageWith(image)), (files) => files.names)).toBeUndefined();
  });

  it("is given up when it keeps the reader busy for too long", () => {
    const read = withFile(fileWith(appImageWith(fixture("xz"))), (reader) => {
      const files = openSquashfs(reader, elfEnd(reader) ?? 0, 60);
      // Reading on for ever, as a forged image could make it
      for (;;) files.file("usr/lib/noise.bin");
    });
    expect(read).toBeUndefined();
  });
});
