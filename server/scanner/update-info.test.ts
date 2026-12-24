import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { elfAppImage } from "../appimage/testing.ts";
import { fakeAppImage } from "../installer/testing.ts";
import { parseUpdateInfo, readUpdateInfo } from "./update-info.ts";

const write = (name: string, data: Uint8Array) => {
  const file = join(mkdtempSync(join(tmpdir(), "imageladen-scan-")), name);
  writeFileSync(file, data);
  return file;
};

describe("readUpdateInfo", () => {
  it("reads the .upd_info section of a type 2 AppImage", () => {
    const info = "gh-releases-zsync|seefahrt|kapitaen|latest|Kapitaen-*x86_64.AppImage.zsync";
    expect(readUpdateInfo(write("k.AppImage", elfAppImage(info)))).toBe(info);
  });

  it("gives nothing for an empty section, a script, a short or a missing file", () => {
    expect(readUpdateInfo(write("e.AppImage", elfAppImage("")))).toBeUndefined();
    expect(readUpdateInfo(write("s.AppImage", fakeAppImage({ files: {} })))).toBeUndefined();
    expect(readUpdateInfo(write("t.AppImage", new Uint8Array([0x7f, 0x45, 0x4c, 0x46])))).toBeUndefined();
    expect(readUpdateInfo("/nonexistent/x.AppImage")).toBeUndefined();
  });

  it("does not trust section headers that point past the end", () => {
    const broken = elfAppImage("gh-releases-zsync|a|b|latest|x");
    new DataView(broken.buffer).setUint16(0x3c, 4000, true);
    expect(readUpdateInfo(write("b.AppImage", broken))).toBeUndefined();
  });
});

describe("parseUpdateInfo", () => {
  it("takes the repository from gh-releases-zsync and nothing from other transports", () => {
    expect(
      parseUpdateInfo("gh-releases-zsync|probono|AppImages|latest|Subsurface-*x86_64.AppImage.zsync"),
    ).toEqual({
      transport: "gh-releases-zsync",
      repo: "probono/AppImages",
      tag: "latest",
      pattern: "Subsurface-*x86_64.AppImage.zsync",
    });
    expect(parseUpdateInfo("zsync|https://example.org/a.zsync")).toEqual({ transport: "zsync" });
    expect(parseUpdateInfo("gh-releases-zsync|../x|y|latest|z")).toEqual({ transport: "gh-releases-zsync" });
  });
});

describe("parseUpdateInfo with dot segments", () => {
  it("names no repository for . or .. as owner or name", () => {
    expect(parseUpdateInfo("gh-releases-zsync|..|..|latest|x.zsync").repo).toBeUndefined();
    expect(parseUpdateInfo("gh-releases-zsync|owner|.|latest|x.zsync").repo).toBeUndefined();
  });
});
