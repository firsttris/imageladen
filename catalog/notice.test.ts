import { describe, expect, it } from "vitest";
import { CATALOG_LICENSE, catalogNotice } from "./notice.ts";

const sources = [
  { title: "AM", url: "https://github.com/ivan-hc/AM", license: "GPL-3.0", use: "names", commit: "abc123" },
  {
    title: "AppImageHub",
    url: "https://github.com/AppImage/appimage.github.io",
    license: "MIT",
    use: "categories",
  },
];

describe("catalog notice", () => {
  it("names every source with its license and commit, and keeps the MIT notice", () => {
    const notice = catalogNotice(sources, {
      AM: "GNU GENERAL PUBLIC LICENSE",
      AppImageHub: "MIT License\n\nCopyright (c) 2016-17 Simon Peter",
    });
    expect(notice).toContain(CATALOG_LICENSE);
    expect(notice).toContain("- AM (https://github.com/ivan-hc/AM), GPL-3.0: names, at commit abc123");
    expect(notice).toContain(
      "- AppImageHub (https://github.com/AppImage/appimage.github.io), MIT: categories",
    );
    expect(notice).toContain("License of AppImageHub:\n\nMIT License\n\nCopyright (c) 2016-17 Simon Peter");
  });

  it("does not repeat the GPL, whose text is the LICENSE next to the notice", () => {
    expect(catalogNotice(sources, { AM: "GNU GENERAL PUBLIC LICENSE" })).not.toContain("License of AM");
  });
});
