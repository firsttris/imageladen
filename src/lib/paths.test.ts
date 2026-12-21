import { describe, expect, it } from "vitest";
import { expandHome, folderToAdd, tildePath } from "./paths.ts";

const home = "/home/ada";

describe("paths", () => {
  it("turns ~ into the home folder and back", () => {
    expect(expandHome("~/AppImages", home)).toBe("/home/ada/AppImages");
    expect(expandHome("~", home)).toBe(home);
    expect(expandHome("/opt/apps", home)).toBe("/opt/apps");
    expect(tildePath("/home/ada/AppImages", home)).toBe("~/AppImages");
    expect(tildePath("/home/adam/x", home)).toBe("/home/adam/x");
    expect(tildePath(home, home)).toBe("~");
  });

  it("takes a folder typed in only as a new absolute path", () => {
    expect(folderToAdd(" ~/Software/ ", home, [])).toBe("/home/ada/Software");
    expect(folderToAdd("Software", home, [])).toBeUndefined();
    expect(folderToAdd("~/AppImages", home, ["/home/ada/AppImages"])).toBeUndefined();
    expect(folderToAdd("/", home, [])).toBe("/");
  });
});

describe("paths with an untidy home or path", () => {
  it("knows a home folder given with a trailing slash", () => {
    expect(tildePath("/home/ada/AppImages", "/home/ada/")).toBe("~/AppImages");
    expect(folderToAdd("~/AppImages", "/home/ada/", ["/home/ada/AppImages"])).toBeUndefined();
  });

  it("takes a folder listed already as the same one when it is written with // or /./", () => {
    expect(folderToAdd("/home/ada//AppImages", home, ["/home/ada/AppImages"])).toBeUndefined();
    expect(folderToAdd("~/./AppImages", home, ["/home/ada/AppImages"])).toBeUndefined();
  });

  it("does not add ~/Applications, which the scan always looks in", () => {
    expect(folderToAdd("~/Applications", home, [])).toBeUndefined();
  });
});
