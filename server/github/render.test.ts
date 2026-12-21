import { describe, expect, it } from "vitest";
import { isGalleryImage, resolveReadmeUrl } from "./readme-urls.ts";
import { renderNotes, renderReadme } from "./render.ts";

const endpoints = {
  api: "https://api.github.com",
  web: "https://github.com",
  raw: "https://raw.githubusercontent.com",
};
const at = (path = "README.md") => ({ repo: "usebruno/bruno", branch: "main", path, endpoints });

describe("resolveReadmeUrl", () => {
  it.each([
    ["docs/shot.png", "image", "https://raw.githubusercontent.com/usebruno/bruno/main/docs/shot.png"],
    ["./docs/shot.png", "image", "https://raw.githubusercontent.com/usebruno/bruno/main/docs/shot.png"],
    ["/assets/a.png", "image", "https://raw.githubusercontent.com/usebruno/bruno/main/assets/a.png"],
    ["../../releases", "link", "https://github.com/usebruno/bruno/releases"],
    ["../../releases/latest", "link", "https://github.com/usebruno/bruno/releases/latest"],
    ["../../issues", "link", "https://github.com/usebruno/bruno/issues"],
    ["../../raw/main/a.png", "image", "https://raw.githubusercontent.com/usebruno/bruno/main/a.png"],
    ["../../wiki", "link", "https://github.com/usebruno/bruno/wiki"],
    [
      "https://github.com/usebruno/bruno/blob/main/a.png",
      "image",
      "https://raw.githubusercontent.com/usebruno/bruno/main/a.png",
    ],
    [
      "https://github.com/a/b/blob/v1/x/y.png?raw=true",
      "image",
      "https://raw.githubusercontent.com/a/b/v1/x/y.png",
    ],
    ["//example.com/a.png", "image", "https://example.com/a.png"],
    ["CONTRIBUTING.md", "link", "https://github.com/usebruno/bruno/blob/main/CONTRIBUTING.md"],
    ["docs/", "link", "https://github.com/usebruno/bruno/blob/main/docs"],
    ["#install", "link", "#install"],
    ["mailto:a@b.c", "link", "mailto:a@b.c"],
    ["https://example.com", "link", "https://example.com"],
    ["javascript:alert(1)", "link", undefined],
    ["data:image/png;base64,AAAA", "image", undefined],
  ] as const)("%s (%s)", (url, kind, expected) => {
    expect(resolveReadmeUrl(url, kind, at())).toBe(expected);
  });

  it("resolves against the README's folder", () => {
    expect(resolveReadmeUrl("shot.png", "image", at("docs/README.md"))).toBe(
      "https://raw.githubusercontent.com/usebruno/bruno/main/docs/shot.png",
    );
  });
});

describe("isGalleryImage", () => {
  it.each([
    ["https://raw.githubusercontent.com/a/b/main/docs/screenshot.png", "Screenshot", true],
    ["https://github.com/user-attachments/assets/3f0e-11", "", true],
    ["https://img.shields.io/github/stars/a/b", "stars", false],
    ["https://raw.githubusercontent.com/a/b/main/logo.png", "", false],
    ["https://raw.githubusercontent.com/a/b/main/x.png", "Project logo", false],
    ["https://raw.githubusercontent.com/a/b/main/diagram.svg", "", false],
    ["https://github.com/a/b/actions/workflows/ci.yml/badge.svg", "", false],
    ["https://flathub.org/assets/badges/flathub-badge-en.png", "", false],
  ])("%s", (src, alt, expected) => {
    expect(isGalleryImage(src, alt)).toBe(expected);
  });

  it("leaves out images set smaller than 200 px", () => {
    expect(isGalleryImage("https://x.org/a.png", "", "64")).toBe(false);
    expect(isGalleryImage("https://x.org/a.png", "", undefined, "120px")).toBe(false);
    expect(isGalleryImage("https://x.org/a.png", "", "800")).toBe(true);
  });

  it("keeps screenshots set in percent, which are no pixel size", () => {
    expect(isGalleryImage("https://x.org/screenshot.png", "", "100%")).toBe(true);
    expect(isGalleryImage("https://x.org/screenshot.png", "", "80%")).toBe(true);
  });

  it("does not throw on a file name with a stray percent sign", () => {
    expect(isGalleryImage("https://x.org/50%-done.png", "")).toBe(true);
  });
});

describe("renderReadme", () => {
  it("renders Markdown with rewritten links and images and fills the gallery", () => {
    const { html, images } = renderReadme(
      "# Bruno\n\n![Screenshot](docs/shot.png)\n\n[![stars](https://img.shields.io/x)](https://example.com)\n\nSee [the guide](docs/guide.md).",
      at(),
    );
    expect(html).toContain('src="https://raw.githubusercontent.com/usebruno/bruno/main/docs/shot.png"');
    expect(html).toContain(
      'href="https://github.com/usebruno/bruno/blob/main/docs/guide.md" target="_blank" rel="noopener noreferrer"',
    );
    expect(images).toEqual([
      { src: "https://raw.githubusercontent.com/usebruno/bruno/main/docs/shot.png", alt: "Screenshot" },
    ]);
  });

  it("rewrites images in raw HTML and drops srcset", () => {
    const { html } = renderReadme(
      '<p align="center"><img src="./a.png" srcset="./a@2x.png 2x" width="600"></p>',
      at(),
    );
    expect(html).toContain('src="https://raw.githubusercontent.com/usebruno/bruno/main/a.png"');
    expect(html).not.toContain("srcset");
  });

  it("turns an image's height into a limit, as GitHub does, and drops the README's own style", () => {
    const { html } = renderReadme(
      '<img height="40" src="a.svg"> <img height="50px" style="margin:0" src="b.png"> <img height="50%" src="c.png">',
      at(),
    );
    const styles = [...html.matchAll(/<img height="([^"]+)"[^>]*?(?: style="([^"]*)")? loading/g)];
    expect(styles.map(([, height, style]) => [height, style])).toEqual([
      ["40", "max-width:min(100%,830px);max-height:40px"],
      ["50px", "max-width:min(100%,830px);max-height:50px"],
      ["50%", "max-width:min(100%,830px)"],
    ]);
    expect(html).not.toContain("margin");
  });

  it("keeps pictures as large as on GitHub, with the width of their table cell", () => {
    const { html } = renderReadme(
      '<table><tr><td width="50%" valign="top"><img width="100%" src="a.png"></td><td width="50%"><img src="b.png"></td></tr></table><img src="c.png">',
      at(),
    );
    expect(html).toContain('<td width="50%" valign="top">');
    expect([...html.matchAll(/max-width:min\(100%, ?(\d+)px\)/g)].map(([, width]) => Number(width))).toEqual([
      415, 415, 830,
    ]);
  });

  it("keeps each picture's width when the sanitizer drops one before it", () => {
    const { html } = renderReadme(
      '<table><tr><td><select><option><img src="x.png"></option></select></td><td><img src="a.png"></td></tr></table><img src="b.png">',
      at(),
    );
    expect([...html.matchAll(/max-width:min\(100%, ?(\d+)px\)/g)].map(([, width]) => Number(width))).toEqual([
      415, 830,
    ]);
  });

  it("removes scripts, event handlers, styles, iframes and javascript links", () => {
    const { html } = renderReadme(
      '<script>alert(1)</script><img src="a.png" onerror="alert(1)"><style>body{}</style><iframe src="https://x"></iframe><a href="javascript:alert(1)">x</a><form><input type="text"></form>',
      at(),
    );
    expect(html).not.toMatch(/script|onerror|<style|iframe|javascript|<form|type="text"/);
  });

  it("renders a README whose image has a stray percent sign in its name", () => {
    const { html } = renderReadme('<img src="https://x.org/50%-done.png">', at());
    expect(html).toContain('src="https://x.org/50%-done.png"');
  });

  it("keeps task list checkboxes, disabled", () => {
    expect(renderReadme("- [x] done", at()).html).toContain('<input checked disabled type="checkbox" />');
  });

  it("shows a README that is not Markdown as text", () => {
    expect(renderReadme("Title\n=====\n<b>", at("README.rst")).html).toBe(
      "<pre>Title\n=====\n&lt;b&gt;</pre>",
    );
  });
});

describe("heading levels", () => {
  it("puts a README's top heading at h2 and keeps the distances", () => {
    const { html } = renderReadme("# Title\n\n## Part\n\n#### Deep", at());
    expect(html).toContain("<h2>Title</h2>");
    expect(html).toContain("<h3>Part</h3>");
    expect(html).toContain("<h5>Deep</h5>");
  });

  it("puts release notes that start at h2 at h3", () => {
    expect(renderNotes("## Changes\n\n### Fixes", "markdown", at())).toBe(
      "<h3>Changes</h3>\n<h4>Fixes</h4>\n",
    );
  });

  it("never goes past h6", () => {
    expect(renderReadme("<h1>a</h1><h6>b</h6>", at()).html).toContain("<h6>b</h6>");
  });
});
