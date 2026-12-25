/**
 * What a search text means (PLAN.md, "Search"), for the service and the demo: its words, what a German word is
 * called in the catalog, whose descriptions are English, and the word meant by a mistyped one.
 */

/** Lower case without accents, as the full-text index keeps its words (`remove_diacritics`) */
const fold = (text: string) => text.toLowerCase().normalize("NFD").replace(/\p{M}/gu, "");

export const wordsOf = (text: string): string[] =>
  fold(text)
    .split(/[^\p{L}\p{N}]+/u)
    .filter(Boolean);

/** German search words, folded, with what stands for them in an English description; several words must all match */
const GERMAN: Record<string, string[]> = {
  abspielen: ["player"],
  aufgaben: ["task", "todo"],
  aufnahme: ["record"],
  aufnehmen: ["record"],
  bild: ["image", "photo"],
  bilder: ["image", "photo"],
  bildbearbeitung: ["image editor", "photo editor"],
  bildbetrachter: ["image viewer"],
  bildschirm: ["screen"],
  bildschirmaufnahme: ["screen record"],
  bildschirmfoto: ["screenshot"],
  brennen: ["burn"],
  buch: ["book"],
  bucher: ["book"],
  buro: ["office"],
  datei: ["file"],
  dateien: ["file"],
  dateimanager: ["file manager"],
  datenbank: ["database"],
  diktieren: ["dictation", "voice"],
  drucken: ["print"],
  entwicklung: ["development"],
  fernsehen: ["tv"],
  fernwartung: ["remote desktop"],
  finanzen: ["finance"],
  foto: ["photo", "image"],
  fotos: ["photo", "image"],
  herunterladen: ["download"],
  horbuch: ["audiobook"],
  kalender: ["calendar"],
  karte: ["map"],
  karten: ["map", "flashcard"],
  konsole: ["terminal", "console"],
  lernen: ["learn", "education"],
  lesen: ["read"],
  malen: ["paint", "draw"],
  mathe: ["math"],
  mindmap: ["mind map"],
  musik: ["music"],
  nachrichten: ["news", "message"],
  noten: ["sheet music", "notation"],
  notiz: ["note"],
  notizen: ["note"],
  passwort: ["password"],
  passworter: ["password"],
  prasentation: ["presentation", "slides"],
  rechner: ["calculator"],
  schach: ["chess"],
  schreiben: ["writing"],
  sicherung: ["backup"],
  spiel: ["game"],
  spiele: ["game"],
  sprache: ["voice", "language"],
  tabelle: ["spreadsheet", "table"],
  tabellenkalkulation: ["spreadsheet"],
  tagebuch: ["journal", "diary"],
  taschenrechner: ["calculator"],
  textverarbeitung: ["word processor"],
  ubersetzen: ["translate", "translation"],
  ubersetzer: ["translate", "translation"],
  uhr: ["clock"],
  verschlusselung: ["encrypt"],
  videobearbeitung: ["video editor"],
  werkzeug: ["tool"],
  wetter: ["weather"],
  zeichnen: ["draw"],
  zeiterfassung: ["time track"],
};

/** A word of the search as its alternatives, each a list of word beginnings that must all match */
export type Term = string[][];

/** The word itself, and what the catalog calls it */
export const termOf = (word: string): Term => [
  [word],
  ...(GERMAN[word] ?? []).map((phrase) => phrase.split(" ")),
];

/** How many slips a word may have: none in a short one, where another word is only a letter away */
const allowedSlips = (word: string) => (word.length < 4 ? 0 : word.length < 8 ? 1 : 2);

/**
 * How many slips are between two words: a letter missing, added or another, or two neighbours swapped (the
 * optimal string alignment distance). Beyond `limit` it stops counting: most words are far from each other
 */
export function slips(a: string, b: string, limit = Number.POSITIVE_INFINITY): number {
  const width = b.length + 1;
  // Three rows of the table, used in turn: a search measures thousands of words, and a table for each took most of
  // its time
  const rows = [0, 1, 2].map(() => new Uint16Array(width));
  const rowAt = (i: number) => rows[(i + 3) % 3] as Uint16Array;
  for (const j of rowAt(0).keys()) rowAt(0)[j] = j;
  const at = (row: Uint16Array, j: number) => row[j] ?? 0;
  // let: the table is filled by position, twice for each of thousands of words
  for (let i = 1; i <= a.length; i++) {
    const [row, above, earlier] = [rowAt(i), rowAt(i - 1), rowAt(i - 2)];
    row[0] = i;
    const lowest = { value: i };
    // let: as above
    for (let j = 1; j < width; j++) {
      const same = a[i - 1] === b[j - 1];
      const swapped = i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1];
      const slips = Math.min(at(above, j) + 1, at(row, j - 1) + 1, at(above, j - 1) + (same ? 0 : 1));
      row[j] = swapped ? Math.min(slips, at(earlier, j - 2) + 1) : slips;
      lowest.value = Math.min(lowest.value, row[j] ?? 0);
    }
    // No later row gets below it, not even by a swap, which adds one to a row at most one below
    if (lowest.value > limit) return limit + 1;
  }
  return at(rowAt(a.length), b.length);
}

/** A word of the catalog and in how many apps it stands */
export type KnownWord = { word: string; apps: number };

/** The catalog's word meant by a mistyped one: the one with the fewest slips, then the one in the most apps */
export function meantBy(word: string, known: readonly KnownWord[]): string | undefined {
  const allowed = allowedSlips(word);
  const [best] = known
    .filter((item) => item.word.length > 3 && Math.abs(item.word.length - word.length) <= allowed)
    .map((item) => ({ ...item, slips: slips(word, item.word, allowed) }))
    .filter((item) => item.slips <= allowed)
    .toSorted((a, b) => a.slips - b.slips || b.apps - a.apps);
  return best?.word;
}

/**
 * The words to search for. One the catalog does not know, neither as the beginning of a word nor in German, is
 * replaced by the one it means; without such a word they stay as they are.
 */
export const correctWords = (
  words: string[],
  isKnown: (word: string) => boolean,
  known: () => readonly KnownWord[],
): string[] => {
  const mistyped = new Set(words.filter((word) => !(word in GERMAN) && !isKnown(word)));
  // Read once and only when needed: the catalog has tens of thousands of words
  const all = mistyped.size > 0 ? known() : [];
  return words.map((word) => (mistyped.has(word) ? (meantBy(word, all) ?? word) : word));
};
