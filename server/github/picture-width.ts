import type { ChildNode, Element } from "domhandler";
import { parseDocument } from "htmlparser2";

/**
 * About the width of a README's text on github.com, from the layout of a repository page at its widest (Primer's
 * 1280 px container less the sidebar, the gutters and the README box's padding). It could not be measured from
 * here, as github.com's stylesheets are out of reach, so it is an estimate.
 */
export const GITHUB_README_WIDTH = 830;

const PERCENT = /^\s*(\d+(?:\.\d+)?)\s*%\s*$/;
const PIXELS = /^\s*(\d+(?:\.\d+)?)\s*(?:px)?\s*$/i;
const CELL = /^t[dh]$/;

const isElement = (node: ChildNode): node is Element => node.type === "tag";
const span = (cell: Element) => Math.max(1, Number.parseInt(cell.attribs.colspan ?? "1", 10) || 1);

/** A share of the space given in percent or pixels; none given leaves the space as it is */
function sized(width: string | undefined, space: number): number | undefined {
  const percent = PERCENT.exec(width ?? "")?.[1];
  if (percent) return (space * Number(percent)) / 100;
  const pixels = PIXELS.exec(width ?? "")?.[1];
  return pixels ? Math.min(space, Number(pixels)) : undefined;
}

/** A cell without a width shares its row with the others in proportion to its columns, as equal columns do */
function cellSpace(cell: Element, rowSpace: number): number {
  const cells = (cell.parent?.children ?? []).filter(isElement).filter((node) => CELL.test(node.name));
  const columns = cells.reduce((sum, node) => sum + span(node), 0) || 1;
  return sized(cell.attribs.width, rowSpace) ?? (rowSpace * span(cell)) / columns;
}

function collect(nodes: ChildNode[], space: number, widths: number[]): void {
  for (const node of nodes.filter(isElement)) {
    if (node.name === "img") widths.push(Math.round(sized(node.attribs.width, space) ?? space));
    collect(node.children, CELL.test(node.name) ? cellSpace(node, space) : space, widths);
  }
}

/**
 * How wide each picture of a README may be, in the order they appear: the space it would have on github.com.
 * Pictures set in percent (`width="100%"`, also in a table cell of `width="50%"`, as in storytold/photocraft)
 * take their share of the column, so on the detail page, whose column is wider than GitHub's, they would grow
 * past the size their README was made for; text and pictures in pixels are not affected.
 */
export function pictureWidths(html: string): number[] {
  const widths: number[] = [];
  collect(parseDocument(html).children, GITHUB_README_WIDTH, widths);
  return widths;
}
