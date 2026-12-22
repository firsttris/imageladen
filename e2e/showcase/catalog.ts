import type { Catalog, CatalogEntry, Category, Featured } from "../../shared/catalog.ts";

/*
 * The apps in the pictures of the README and the docs (zz-docs-screenshots.spec.ts): made up, like the tests' sample
 * catalog, but enough to fill Discover, each with an icon of its own (icons.ts). No real app's name or logo, which
 * belong to their projects. The idea is from firsttris/laufzeit (scripts/screenshots-art.mjs).
 */

const DAY = 86_400_000;
/** Dates count back from today, so the lists and the app of the week come out the same whenever pictures are taken */
const daysAgo = (days: number) => new Date(Date.now() - days * DAY).toISOString().slice(0, 10);

type App = {
  name: string;
  summary: string;
  repo: string;
  category: Category;
  stars: number;
  /** Age of the repository and of the last release, in days */
  age: number;
  released: number;
  screenshot?: string;
};

const apps = {
  kapitaen: {
    name: "Kapitän",
    summary: "Sea battle for two, also over the network",
    repo: "seefahrt/kapitaen",
    category: "games",
    stars: 2140,
    age: 60,
    released: 4,
  },
  papagei: {
    name: "Papagei",
    summary: "Turns speech into text, on your own computer",
    repo: "vogelhaus/papagei",
    category: "ai",
    stars: 6800,
    age: 210,
    released: 2,
  },
  // The only app with a catalog screenshot and thus the only candidate for the app of the week (shared/week.ts)
  sternwarte: {
    name: "Sternwarte",
    summary: "Your guide to the night sky",
    repo: "himmelsblick/sternwarte",
    category: "science-education",
    stars: 9300,
    age: 420,
    released: 9,
    screenshot: "screenshots/sternwarte.svg",
  },
  postbote: {
    name: "Postbote",
    summary: "Open API client that stores collections as files",
    repo: "briefkasten/postbote",
    category: "development",
    stars: 12400,
    age: 700,
    released: 6,
  },
  plattenteller: {
    name: "Plattenteller",
    summary: "Music player for the albums you own",
    repo: "rille33/plattenteller",
    category: "multimedia",
    stars: 7600,
    age: 520,
    released: 12,
  },
  notizkiste: {
    name: "Notizkiste",
    summary: "Markdown notes, offline",
    repo: "zettelwirtschaft/notizkiste",
    category: "office",
    stars: 15200,
    age: 1200,
    released: 8,
  },
  pinselstrich: {
    name: "Pinselstrich",
    summary: "Painting with brushes that feel like real ones",
    repo: "farbtopf/pinselstrich",
    category: "graphics",
    stars: 18900,
    age: 1900,
    released: 21,
  },
  kartentisch: {
    name: "Kartentisch",
    summary: "Maps and hiking routes without a connection",
    repo: "wanderweg/kartentisch",
    category: "utilities",
    stars: 4100,
    age: 480,
    released: 15,
  },
  rechenkern: {
    name: "Rechenkern",
    summary: "Processor, memory and disks at a glance",
    repo: "taktgeber/rechenkern",
    category: "system",
    stars: 5200,
    age: 800,
    released: 18,
  },
  geheimfach: {
    name: "Geheimfach",
    summary: "Passwords in one encrypted file",
    repo: "schlosserei/geheimfach",
    category: "utilities",
    stars: 8700,
    age: 1500,
    released: 11,
  },
  lichtspiel: {
    name: "Lichtspiel",
    summary: "Video player that finds the subtitles",
    repo: "leinwand/lichtspiel",
    category: "multimedia",
    stars: 6100,
    age: 1100,
    released: 25,
  },
  schnappschuss: {
    name: "Schnappschuss",
    summary: "Screenshots with arrows and notes",
    repo: "blende8/schnappschuss",
    category: "graphics",
    stars: 3900,
    age: 760,
    released: 30,
  },
  funkturm: {
    name: "Funkturm",
    summary: "Radio stations from all over the world",
    repo: "mittelwelle/funkturm",
    category: "internet",
    stars: 2700,
    age: 640,
    released: 14,
  },
  faltblatt: {
    name: "Faltblatt",
    summary: "Join, split and sort the pages of a PDF",
    repo: "papierkram/faltblatt",
    category: "office",
    stars: 4400,
    age: 1300,
    released: 33,
  },
  rohrpost: {
    name: "Rohrpost",
    summary: "Sends files to any computer in the house",
    repo: "briefkasten/rohrpost",
    category: "internet",
    stars: 3300,
    age: 980,
    released: 28,
  },
  apfelmus: {
    name: "Apfelmus",
    summary: "A cooking timer for several pots",
    repo: "kochtopf/apfelmus",
    category: "utilities",
    stars: 640,
    age: 400,
    released: 40,
  },
} satisfies Record<string, App>;

export type ShowcaseId = keyof typeof apps;

const entry = ([id, { age, released, ...app }]: [string, App]): CatalogEntry => ({
  id,
  ...app,
  license: "GPL-3.0",
  created: daysAgo(age),
  lastRelease: daysAgo(released),
  defaultBranch: "main",
  readmePath: "README.md",
  icon: `icons/${id}.svg`,
});

export const showcaseCatalog: Catalog = {
  version: 1,
  generatedAt: new Date().toISOString(),
  entries: Object.entries(apps).map(entry),
};

export const showcaseFeatured: Featured = {
  collections: [
    {
      id: "offline",
      title: { en: "Works offline", de: "Funktioniert offline" },
      text: { en: "Apps that need no account", de: "Apps ohne Konto" },
      apps: ["notizkiste", "kartentisch", "geheimfach", "plattenteller"] satisfies ShowcaseId[],
    },
  ],
};

/** Kapitän's README for the detail page: its pictures (pictures.ts) become the gallery */
export const showcaseReadme = `# Kapitän

[![build](https://img.shields.io/badge/build-passing-green)](https://example.com)

Sea battle for two: place your fleet, call your shots and sink the other one first.

![Title screen](docs/title.png)
![A battle](docs/battle.png)
![Placing the ships](docs/harbour.png)

## Features

- Two players on one computer, or over the network
- Three sizes of the sea and fleets of your own
- Works without an account
`;
