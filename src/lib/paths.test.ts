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
