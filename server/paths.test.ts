import { describe, expect, it } from "vitest";
import { resolvePaths } from "./paths.ts";

describe("resolvePaths", () => {
  it("derives every path from HOME", () => {
    const paths = resolvePaths({ HOME: "/home/a" });
    expect(paths.applications).toBe("/home/a/Applications");
    expect(paths.database).toBe("/home/a/.local/share/imageladen/imageladen.db");
    expect(paths.desktopEntries).toBe("/home/a/.local/share/applications");
  });

  it("honours XDG_DATA_HOME", () => {
    expect(resolvePaths({ HOME: "/home/a", XDG_DATA_HOME: "/data" }).data).toBe("/data/imageladen");
  });

  it("fails without HOME", () => {
    expect(() => resolvePaths({})).toThrow("HOME");
  });
});
