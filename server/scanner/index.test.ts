import { describe, expect, it } from "vitest";
import { nameStem, versionOf } from "./index.ts";

describe("nameStem", () => {
  it("keeps the words before the version or the architecture", () => {
    expect(nameStem("Bruno_2.3.0_x86_64.AppImage")).toEqual(["bruno"]);
    expect(nameStem("Orca-Slicer-v2.2.0-x86_64.AppImage")).toEqual(["orca", "slicer"]);
    expect(nameStem("Obsidian-1.8.4.AppImage")).toEqual(["obsidian"]);
    expect(nameStem("zen-x86_64.AppImage")).toEqual(["zen"]);
    expect(nameStem("1.0.AppImage")).toEqual([]);
  });
});

describe("versionOf", () => {
  it("takes the first dotted number that stands on its own", () => {
    expect(versionOf("Bruno_2.3.0_x86_64.AppImage")).toBe("2.3.0");
    expect(versionOf("App-v2.1.0-beta.1-x86_64.AppImage")).toBe("2.1.0-beta.1");
    expect(versionOf("BambuStudio_ubuntu24.04-v02.09.02.65.AppImage")).toBe("02.09.02.65");
    expect(versionOf("zen-x86_64.AppImage")).toBeUndefined();
  });
});

describe("nameStem with a name that starts with a digit", () => {
  it("keeps a leading word that is not a version", () => {
    expect(nameStem("0ad-0.27.0-x86_64.AppImage")).toEqual(["0ad"]);
    expect(nameStem("v2rayN-7.1.0-linux64.AppImage")).toEqual(["v2rayn"]);
  });
});
