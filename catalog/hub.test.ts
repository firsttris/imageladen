import { describe, expect, it } from "vitest";
import { parseHubEntry } from "./hub.ts";

const entry = `---
layout: app

permalink: /Example/
description: An example

icons:
  - Example/icons/512x512/example.png

screenshots:
  - Example/screenshot.png

license: MIT

links:
  - type: GitHub
    url: someone/example
  - type: Download
    url: https://github.com/someone/example/releases

desktop:
  Desktop Entry:
    Name: Example App
    Categories: Network;Chat;
---
`;

describe("parseHubEntry", () => {
  it("reads repository, name, categories, icon, screenshot and license", () => {
    expect(parseHubEntry(entry)).toEqual({
      repo: "someone/example",
      name: "Example App",
      desktopCategories: ["Network", "Chat"],
      icon: "https://appimage.github.io/database/Example/icons/512x512/example.png",
      screenshot: "https://appimage.github.io/database/Example/screenshot.png",
      license: "MIT",
    });
  });

  it("takes a full GitHub URL as the link", () => {
    const text = "---\nlinks:\n  - type: GitHub\n    url: https://github.com/a/b\n---\n";
    expect(parseHubEntry(text)?.repo).toBe("a/b");
  });

  it("gives nothing without front matter", () => {
    expect(parseHubEntry("# just text")).toBeUndefined();
  });
});
