import { marked } from "marked";
import sanitizeHtml from "sanitize-html";
import { anchorId, withHeadingAnchors } from "./anchors.ts";
import { pictureWidths } from "./picture-width.ts";
import { isGalleryImage, type ReadmeLocation, resolveReadmeUrl } from "./readme-urls.ts";

export type Rendered = { html: string; images: { src: string; alt: string }[] };

const MAX_GALLERY = 10;
const MARKDOWN = /\.(md|markdown|mdown)$/i;

const escapeHtml = (text: string) =>
  text.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c] ?? c);

/**
 * Renders a README for the detail page. The HTML is sanitized: it is shown inside the interface, which holds
 * the token of the service, so no script, style, form or event handler may pass. Links open outside the app.
 */
export function renderReadme(text: string, location: ReadmeLocation): Rendered {
  const isMarkdown = MARKDOWN.test(location.path) || !/\.[a-z]+$/i.test(location.path);
  return sanitize(isMarkdown ? markdown(text) : `<pre>${escapeHtml(text)}</pre>`, location, {
    top: README_TOP,
    anchored: true,
  });
}

/** Release notes: Markdown from the API, HTML from the Atom feed; relative links resolve against the tag */
export const renderNotes = (text: string, format: "markdown" | "html", location: ReadmeLocation): string =>
  sanitize(format === "markdown" ? markdown(text) : text, location, { top: NOTES_TOP }).html;

/**
 * The page has its own h1 (the app's name), a release its h2; a README's or a note's top heading goes one level
 * below, the others keep their distance to it, so the outline of the page stays in order.
 */
const README_TOP = 2;
const NOTES_TOP = 3;

const HEADING = /^h([1-6])$/;

function headingShift(raw: string, top: number): (tag: string) => string {
  const levels = [...raw.matchAll(/<h([1-6])[\s>]/gi)].map(([, level]) => Number(level));
  const shift = levels.length > 0 ? top - Math.min(...levels) : 0;
  return (tag) => {
    const level = Number(HEADING.exec(tag)?.[1]);
    return `h${Math.min(6, Math.max(1, level + shift))}`;
  };
}

const PIXELS = /^\d+(\.\d+)?px$/;
const WIDTH_LIMIT = /^min\(100%, ?\d+px\)$/;

/**
 * GitHub shows an image's height attribute as a limit: its renderer adds `height: auto; max-height: <height>px`,
 * so a badge set to height="40" shrinks to 40 px with its width in proportion and a smaller one keeps its own size
 * (seen on github.com for ente/ente and upscayl/upscayl, 2026-12-21). Inside a <picture> it adds nothing and the
 * attribute sets the height; the detail page's stylesheet does that part (src/styles.css).
 */
function heightLimit(height: string | undefined): string | undefined {
  const pixels = /^\s*(\d+(?:\.\d+)?)(?:px)?\s*$/i.exec(height ?? "")?.[1];
  return pixels ? `${pixels}px` : undefined;
}

/** Hands out the pictures' widths in the order the parser opens them */
function pictureCursor(widths: number[]) {
  const opened = { pictures: 0 };
  return {
    open: (name: string) => {
      if (name === "img") opened.pictures += 1;
    },
    current: () => widths[opened.pictures - 1],
  };
}

/**
 * A picture's attributes for the page: its address resolved, its srcset and own style dropped, its width on GitHub
 * and its height attribute as limits, and loaded lazily. It joins the gallery if it looks like a screenshot.
 */
function picture(
  attribs: sanitizeHtml.Attributes,
  location: ReadmeLocation,
  width: number | undefined,
  images: Rendered["images"],
): sanitizeHtml.Attributes {
  const src = attribs.src ? resolveReadmeUrl(attribs.src, "image", location) : undefined;
  const alt = attribs.alt ?? "";
  if (
    src &&
    isGalleryImage(src, alt, attribs.width, attribs.height) &&
    !images.some((image) => image.src === src)
  ) {
    images.push({ src, alt });
  }
  const { srcset: _srcset, style: _style, ...rest } = attribs;
  const maxHeight = heightLimit(attribs.height);
  const style = [
    ...(width === undefined ? [] : [`max-width:min(100%,${width}px)`]),
    ...(maxHeight ? [`max-height:${maxHeight}`] : []),
  ].join(";");
  // A picture without a text says nothing to a screen reader either way; marked as decorative it is skipped
  return { ...rest, alt, ...(src ? { src } : {}), ...(style ? { style } : {}), loading: "lazy" };
}

const markdown = (text: string) => marked.parse(text, { gfm: true, async: false }) as string;

type Options = {
  /** The level of the top heading */
  top: number;
  /** Whether links to its own headings lead there; release notes stand several to a page, so theirs go nowhere */
  anchored?: boolean;
};

function sanitize(raw: string, location: ReadmeLocation, { top, anchored = false }: Options): Rendered {
  const images: Rendered["images"] = [];
  const heading = headingShift(raw, top);
  const headings = Object.fromEntries(
    ["h1", "h2", "h3", "h4", "h5", "h6"].map((tag) => [
      tag,
      (_: string, attribs: sanitizeHtml.Attributes) => ({ tagName: heading(tag), attribs }),
    ]),
  );
  // Each picture's width on github.com, found in a first pass over the same HTML; the sanitizer's parser meets the
  // pictures in the same order, and onOpenTag sees every one, also those it drops
  const widths = pictureCursor(pictureWidths(raw));
  const html = sanitizeHtml(raw, {
    allowedTags: [
      ...sanitizeHtml.defaults.allowedTags.filter((tag) => tag !== "style"),
      "img",
      "picture",
      "source",
      "details",
      "summary",
      "h1",
      "h2",
      "kbd",
      "del",
      "ins",
      "sup",
      "sub",
      "input",
    ],
    allowedAttributes: {
      ...(anchored ? { "*": ["id"] } : {}),
      a: ["href", "title", "target", "rel"],
      img: ["src", "alt", "title", "width", "height", "align", "loading", "style"],
      source: ["srcset", "media", "type"],
      input: ["type", "checked", "disabled"],
      // GitHub keeps these on cells (html-pipeline, sanitization_filter.rb); a width sets a picture's share
      td: ["align", "valign", "width", "colspan", "rowspan"],
      th: ["align", "valign", "width", "colspan", "rowspan"],
      p: ["align"],
      div: ["align"],
      h1: ["align"],
      h2: ["align"],
      h3: ["align"],
      details: ["open"],
    },
    allowedStyles: { img: { "max-height": [PIXELS], "max-width": [WIDTH_LIMIT] } },
    allowedSchemes: ["http", "https", "mailto"],
    allowedSchemesByTag: {},
    allowProtocolRelative: false,
    onOpenTag: widths.open,
    transformTags: {
      ...headings,
      a: (tagName, attribs) => {
        const target = attribs.href ? resolveReadmeUrl(attribs.href, "link", location) : undefined;
        const external = target !== undefined && !target.startsWith("#");
        const href = external || !target ? target : anchored ? `#${anchorId(target.slice(1))}` : undefined;
        const id = attribs.id ?? attribs.name;
        return {
          tagName,
          attribs: {
            ...(id ? { id } : {}),
            ...(attribs.title ? { title: attribs.title } : {}),
            ...(href ? { href } : {}),
            ...(external ? { target: "_blank", rel: "noopener noreferrer" } : {}),
          },
        };
      },
      img: (tagName, attribs) => ({ tagName, attribs: picture(attribs, location, widths.current(), images) }),
      source: (tagName, attribs) => {
        const first = attribs.srcset?.split(",")[0]?.trim().split(/\s+/)[0];
        const srcset = first ? resolveReadmeUrl(first, "image", location) : undefined;
        return { tagName, attribs: { ...attribs, ...(srcset ? { srcset } : { srcset: "" }) } };
      },
      input: (tagName, attribs) => ({ tagName, attribs: { ...attribs, disabled: "" } }),
      // After the transform of the tag itself
      "*": (tagName, { id, ...attribs }) => ({
        tagName,
        attribs: id ? { ...attribs, id: anchorId(id) } : attribs,
      }),
    },
    exclusiveFilter: (frame) => frame.tag === "input" && frame.attribs.type !== "checkbox",
  });
  return { html: anchored ? withHeadingAnchors(html) : html, images: images.slice(0, MAX_GALLERY) };
}
