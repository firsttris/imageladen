import { describe, expect, it } from "vitest";
import { sampleCatalog } from "../server/catalog/testing.ts";
import { absoluteCatalog, relativePaths } from "./snapshot.ts";

const base = "https://firsttris.github.io/imageladen/catalog/catalog.json";
const [first] = sampleCatalog.entries;
if (!first) throw new Error("the sample catalog is empty");
const { screenshot: _, ...plain } = first;
const catalog = {
  ...sampleCatalog,
  entries: [
    { ...plain, icon: "icons/bruno.webp", screenshot: "https://example.org/shot.png" },
    { ...plain, id: "other", icon: "https://github.com/someone.png" },
  ],
};

describe("release snapshot", () => {
  it("resolves relative icons against the published catalog and keeps absolute addresses", () => {
    const [relative, avatar] = absoluteCatalog(catalog, base).entries;
    expect(relative?.icon).toBe("https://firsttris.github.io/imageladen/catalog/icons/bruno.webp");
    expect(relative?.screenshot).toBe("https://example.org/shot.png");
    expect(avatar?.icon).toBe("https://github.com/someone.png");
    expect(avatar).not.toHaveProperty("screenshot");
  });

  it("names the paths that are still relative, and none after resolving", () => {
    expect(relativePaths(catalog)).toEqual(["icons/bruno.webp"]);
    expect(relativePaths(absoluteCatalog(catalog, base))).toEqual([]);
  });
});
