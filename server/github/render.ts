import { marked } from "marked";
import sanitizeHtml from "sanitize-html";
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
  return sanitize(isMarkdown ? markdown(text) : `<pre>${escapeHtml(text)}</pre>`, location);
}

/** Release notes: Markdown from the API, HTML from the Atom feed; relative links resolve against the tag */
export const renderNotes = (text: string, format: "markdown" | "html", location: ReadmeLocation): string =>
  sanitize(format === "markdown" ? markdown(text) : text, location).html;

const markdown = (text: string) => marked.parse(text, { gfm: true, async: false }) as string;

function sanitize(raw: string, location: ReadmeLocation): Rendered {
  const images: Rendered["images"] = [];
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
      a: ["href", "title", "target", "rel"],
      img: ["src", "alt", "title", "width", "height", "align", "loading"],
      source: ["srcset", "media", "type"],
      input: ["type", "checked", "disabled"],
      td: ["align"],
      th: ["align"],
      p: ["align"],
      div: ["align"],
      h1: ["align"],
      h2: ["align"],
      h3: ["align"],
      details: ["open"],
    },
    allowedSchemes: ["http", "https", "mailto"],
    allowedSchemesByTag: {},
    allowProtocolRelative: false,
    transformTags: {
      a: (tagName, attribs) => {
        const href = attribs.href ? resolveReadmeUrl(attribs.href, "link", location) : undefined;
        const external = href !== undefined && !href.startsWith("#");
        return {
          tagName,
          attribs: {
            ...(attribs.title ? { title: attribs.title } : {}),
            ...(href ? { href } : {}),
            ...(external ? { target: "_blank", rel: "noopener noreferrer" } : {}),
          },
        };
      },
      img: (tagName, attribs) => {
        const src = attribs.src ? resolveReadmeUrl(attribs.src, "image", location) : undefined;
        const alt = attribs.alt ?? "";
        if (
          src &&
          isGalleryImage(src, alt, attribs.width, attribs.height) &&
          !images.some((image) => image.src === src)
        ) {
          images.push({ src, alt });
        }
        const { srcset: _srcset, ...rest } = attribs;
        return { tagName, attribs: { ...rest, ...(src ? { src } : {}), loading: "lazy" } };
      },
      source: (tagName, attribs) => {
        const first = attribs.srcset?.split(",")[0]?.trim().split(/\s+/)[0];
        const srcset = first ? resolveReadmeUrl(first, "image", location) : undefined;
        return { tagName, attribs: { ...attribs, ...(srcset ? { srcset } : { srcset: "" }) } };
      },
      input: (tagName, attribs) => ({ tagName, attribs: { ...attribs, disabled: "" } }),
    },
    exclusiveFilter: (frame) => frame.tag === "input" && frame.attribs.type !== "checkbox",
  });
  return { html, images: images.slice(0, MAX_GALLERY) };
}
