import { entryValue, parseDesktop } from "./desktop.ts";

/**
 * The name an app is recorded with. The first install or adopt picks it, in this order: `Name=` of the AppImage's
 * own desktop entry (AppImage specification: the `.desktop` file in the root of the image), the catalog's name,
 * the repository's name as written on GitHub, and only last one made from the file name. An app already recorded
 * keeps its name (PLAN.md, module `installer`).
 */

/** `Name=` of the main group; localized keys (`Name[de]`) are not it */
export function embeddedName(desktop: string | undefined): string | undefined {
  if (!desktop) return undefined;
  return entryValue(parseDesktop(desktop), "Desktop Entry", "Name") || undefined;
}

export const chooseName = (recorded: string | undefined, embedded: string | undefined, fallback: string) =>
  recorded ?? embedded ?? fallback;

/** Roman numerals up to 39 (`ii`, `iv`, `xiii`): sequels and editions */
const ROMAN = /^(?=[ivx]+$)x{0,3}(?:ix|iv|v?i{0,3})$/;
/** Joining words that stay lower case after the first word (English title case) */
const SMALL = new Set([
  "a",
  "an",
  "and",
  "as",
  "at",
  "by",
  "for",
  "in",
  "nor",
  "of",
  "on",
  "or",
  "the",
  "to",
  "vs",
  "via",
  "with",
]);

const titleWord = (word: string, index: number) => {
  if (ROMAN.test(word)) return word.toUpperCase();
  if (index > 0 && SMALL.has(word)) return word;
  return word.charAt(0).toUpperCase() + word.slice(1);
};

/** A name from the lower-case words of a file name: `god of war iii remastered` → `God of War III Remastered` */
export const titleOf = (words: string[]) => words.map(titleWord).join(" ");
