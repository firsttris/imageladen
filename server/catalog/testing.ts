import type { Catalog, CatalogEntry } from "../../shared/catalog.ts";

/** Made-up entries for tests; names and numbers are sample data, not taken from the sources */
const entry = (overrides: Partial<CatalogEntry> & Pick<CatalogEntry, "id" | "name">): CatalogEntry => ({
  summary: "",
  repo: `example/${overrides.id}`,
  category: "other",
  stars: 0,
  license: "MIT",
  lastRelease: "2026-01-01",
  defaultBranch: "main",
  readmePath: "README.md",
  icon: `icons/${overrides.id}.webp`,
  ...overrides,
});

export const sampleCatalog: Catalog = {
  version: 1,
  generatedAt: "2026-12-20T00:00:00.000Z",
  entries: [
    entry({
      id: "postbote",
      created: "2026-09-01",
      name: "Postbote",
      summary: "Open API client that stores collections as files",
      category: "development",
      stars: 900,
      lastRelease: "2026-12-10",
    }),
    entry({
      id: "rohrpost",
      created: "2021-03-01",
      name: "Rohrpost",
      summary: "Lightweight API client for REST and GraphQL",
      category: "development",
      stars: 1500,
      lastRelease: "2026-11-01",
    }),
    entry({
      id: "apfelmus",
      name: "Apfelmus",
      summary: "A cooking timer",
      category: "utilities",
      stars: 30,
      lastRelease: null,
    }),
    entry({
      id: "kapitaen",
      created: "2026-11-20",
      name: "Kapitän",
      summary: "Sea battle game",
      category: "games",
      stars: 400,
      lastRelease: "2026-12-18",
      repo: "seefahrt/kapitaen",
    }),
    entry({
      id: "notizkiste",
      created: "2023-01-01",
      name: "Notizkiste",
      summary: "Markdown notes, offline",
      category: "office",
      stars: 1240,
      lastRelease: "2026-12-14",
    }),
    entry({
      id: "pinselstrich",
      created: "2015-05-01",
      name: "Pinselstrich",
      summary: "Painting program",
      category: "graphics",
      stars: 2200,
      lastRelease: "2026-10-02",
    }),
  ],
};
