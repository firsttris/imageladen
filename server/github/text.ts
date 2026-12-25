/** Small helpers for the XML and HTML GitHub sends; enough for the Atom feed, not a general parser */

/** A URL's part with its escapes decoded; a stray "%" that is no escape leaves it as it is */
export const decodeEscapes = (text: string): string => {
  try {
    return decodeURIComponent(text);
  } catch {
    return text;
  }
};

const LAST_CODE_POINT = 0x10ffff;

/** A numeric reference beyond Unicode stands for the replacement character, as in a browser */
const character = (code: number) => String.fromCodePoint(code <= LAST_CODE_POINT ? code : 0xfffd);

const ENTITIES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'" };
export const decode = (text: string) =>
  text.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (whole, name: string) =>
    name.startsWith("#x")
      ? character(Number.parseInt(name.slice(2), 16))
      : name.startsWith("#")
        ? character(Number(name.slice(1)))
        : (ENTITIES[name.toLowerCase()] ?? whole),
  );
export const field = (entry: string, tag: string) =>
  new RegExp(`<${tag}(?:\\s[^>]*)?>([\\s\\S]*?)</${tag}>`).exec(entry)?.[1];
/** Plain text of an HTML fragment, for the command line and the notes from the feed */
export const htmlToText = (html: string) =>
  decode(html.replace(/<br\s*\/?>|<\/(p|li|h\d|div)>/gi, "\n").replace(/<[^>]+>/g, ""))
    .replace(/\n{3,}/g, "\n\n")
    .trim();
