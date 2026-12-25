import type { ChildNode, Element } from "domhandler";
import { parseDocument } from "htmlparser2";
import { decodeEscapes } from "./text.ts";

/** Before every id of a README, so none of them is one of the page's own (GitHub writes `user-content-`) */
const PREFIX = "readme-";

/** The id of a place in a README, from an `id`, a `name` or a link's `#…`; GitHub matches them in any case */
export const anchorId = (name: string) => `${PREFIX}${decodeEscapes(name).toLowerCase()}`;

const isElement = (node: ChildNode): node is Element => node.type === "tag";
const textOf = (node: ChildNode): string =>
  node.type === "text" ? node.data : isElement(node) ? node.children.map(textOf).join("") : "";

const HEADING = /^h[1-6]$/;

const headings = (nodes: ChildNode[]): Element[] =>
  nodes
    .filter(isElement)
    .flatMap((node) =>
      HEADING.test(node.name) ? [node, ...headings(node.children)] : headings(node.children),
    );

/** A heading's text as GitHub makes an anchor of it: lower case, spaces as hyphens, no other punctuation */
const slugOf = (text: string) =>
  text
    .trim()
    .toLowerCase()
    .replace(/[^\p{L}\p{M}\p{N}\p{Pc}\- ]/gu, "")
    .replace(/ /g, "-");

/**
 * Gives each heading of sanitized HTML its anchor as id; one that was there before gets a number. A heading with an
 * id of its own keeps that, and the anchor goes in front of its text. Works on what the page shows, so nothing the
 * sanitizer dropped or moved is counted.
 */
export function withHeadingAnchors(html: string): string {
  const seen = new Map<string, number>();
  const { children } = parseDocument(html, { withStartIndices: true });
  const inserts = headings(children).flatMap((node) => {
    const slug = slugOf(textOf(node));
    const count = seen.get(slug) ?? 0;
    seen.set(slug, count + 1);
    const id = `id="${anchorId(count === 0 ? slug : `${slug}-${count}`)}"`;
    if (node.startIndex === null) return [];
    if (!node.attribs.id) return [{ at: node.startIndex + `<${node.name}`.length, text: ` ${id}` }];
    const inside = node.children[0]?.startIndex;
    return typeof inside === "number" ? [{ at: inside, text: `<a ${id}></a>` }] : [];
  });
  return inserts
    .toReversed()
    .reduce((text, item) => text.slice(0, item.at) + item.text + text.slice(item.at), html);
}
