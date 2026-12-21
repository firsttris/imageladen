import { describe, expect, it } from "vitest";
import { GITHUB_README_WIDTH, pictureWidths } from "./picture-width.ts";

const half = GITHUB_README_WIDTH / 2;

describe("pictureWidths", () => {
  it.each([
    ["a picture alone has the README's width", '<p><img src="a.png"></p>', [GITHUB_README_WIDTH]],
    ["width in percent takes its share", '<img width="100%"><img width="30%">', [830, 249]],
    ["width in pixels is a limit within the space", '<img width="200"><img width="2000px">', [200, 830]],
    [
      "a cell of width 50% halves the space (storytold/photocraft)",
      '<table><tr><td width="50%"><img width="100%"></td><td width="50%"><img width="100%"></td></tr></table>',
      [half, half],
    ],
    [
      "cells without a width share the row equally",
      "<table><tr><td><img></td><td><img></td><td>text</td></tr></table>",
      [277, 277],
    ],
    [
      "a cell spanning columns gets their share",
      '<table><tr><td colspan="2"><img></td><td><img></td></tr></table>',
      [553, 277],
    ],
    ["a cell in pixels", '<table><tr><td width="300"><img></td></tr></table>', [300]],
    [
      "shares multiply in nested tables",
      '<table><tr><td width="50%"><table><tr><td width="50%"><img></td></tr></table></td></tr></table>',
      [208],
    ],
    ["header cells count as cells", "<table><tr><th><img></th><th>x</th></tr></table>", [half]],
  ])("%s", (_, html, expected) => {
    expect(pictureWidths(html)).toEqual(expected);
  });
});
