import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { isEstablished } from "../../shared/catalog.ts";
import { openDatabase } from "../db/client.ts";
import {
  categoryCounts,
  findByRepo,
  ftsQuery,
  getEntry,
  loadedVersion,
  searchCatalog,
  syncCatalog,
} from "./store.ts";
import { sampleCatalog } from "./testing.ts";

const loaded = () => {
  const db = openDatabase(":memory:");
  syncCatalog(db, sampleCatalog, "test");
  return db;
};

const ids = (result: { entries: { id: string }[] }) => result.entries.map((entry) => entry.id);

describe("catalog store", () => {
  it("loads a catalog once per version", () => {
    const db = loaded();
    expect(loadedVersion(db)).toBe(sampleCatalog.generatedAt);
    expect(syncCatalog(db, sampleCatalog, "test")).toBe(false);
    expect(syncCatalog(db, { ...sampleCatalog, generatedAt: "later", entries: [] }, "test")).toBe(true);
    expect(searchCatalog(db, {}).total).toBe(0);
  });

  it("finds by name, description and repository, by word prefix", () => {
    const db = loaded();
    expect(ids(searchCatalog(db, { q: "api" }))).toEqual(expect.arrayContaining(["postbote", "rohrpost"]));
    expect(ids(searchCatalog(db, { q: "notiz" }))).toEqual(["notizkiste"]);
    expect(ids(searchCatalog(db, { q: "seefahrt" }))).toEqual(["kapitaen"]);
    expect(ids(searchCatalog(db, { q: "kapitan" }))).toEqual(["kapitaen"]);
    expect(searchCatalog(db, { q: "nothing-like-this" }).total).toBe(0);
  });

  it("puts the app people look for first: by the words, its stars, and an exact name", () => {
    const db = openDatabase(":memory:");
    const [sample] = sampleCatalog.entries;
    if (!sample) throw new Error("no sample");
    const app = (id: string, name: string, stars: number, summary = "") => ({
      ...sample,
      ...{ id, name, stars, summary, repo: `example/${id}` },
    });
    const entries = [
      app("wrapper", "Desktop Browser", 8, "Chrome in a window"),
      app("sea", "Sea Browser", 46_000, "A calm browser"),
      app("translator", "Translator", 25_000, "Translates in the browser"),
      app("sea-tools", "Sea Browser Tools", 9000),
      app("see", "Sea", 3),
    ];
    syncCatalog(db, { ...sampleCatalog, entries }, "test");
    expect(ids(searchCatalog(db, { q: "browser" }))[0]).toBe("sea");
    expect(ids(searchCatalog(db, { q: "Desktop Browser " }))).toEqual(["wrapper"]);
    expect(ids(searchCatalog(db, { q: "browser", limit: 2, offset: 1 }))).toHaveLength(2);
    expect(searchCatalog(db, { q: "browser", limit: 1 }).total).toBe(4);
  });

  it("takes FTS syntax in the input as text", () => {
    expect(ftsQuery(["api", "or"])).toBe('(("api"*)) AND (("or"*))');
    expect(ftsQuery([])).toBeUndefined();
    expect(searchCatalog(loaded(), { q: '" *' }).total).toBe(0);
    expect(() => searchCatalog(loaded(), { q: 'NEAR("a" "b")' })).not.toThrow();
  });

  it("finds what a mistyped word means and says so", () => {
    const db = loaded();
    expect(searchCatalog(db, { q: "notizkitse" })).toMatchObject({ total: 1, corrected: "notizkiste" });
    expect(searchCatalog(db, { q: "markdwon notes" }).corrected).toBe("markdown notes");
    expect(searchCatalog(db, { q: "notes" }).corrected).toBeUndefined();
    expect(searchCatalog(db, { q: "xqzwv" })).toEqual({ total: 0, entries: [] });
  });

  it("finds English descriptions by German words", () => {
    const db = loaded();
    expect(ids(searchCatalog(db, { q: "Spiele" }))).toEqual(["kapitaen"]);
    expect(ids(searchCatalog(db, { q: "zeichnen malen" }))).toEqual([]);
    expect(ids(searchCatalog(db, { q: "malen" }))).toEqual(["pinselstrich"]);
  });

  it("leaves out small, old and archived projects when asked", () => {
    const db = openDatabase(":memory:");
    const changed = {
      rohrpost: { stars: 9 },
      kapitaen: { archived: true },
      notizkiste: { lastRelease: "2024-12-20" },
    };
    const entries = sampleCatalog.entries.map((entry) => ({
      ...entry,
      ...changed[entry.id as keyof typeof changed],
    }));
    syncCatalog(db, { ...sampleCatalog, entries }, "test");
    // Apfelmus never released anything
    const result = searchCatalog(db, { established: true, sort: "name" }, "2026-12-21");
    expect(ids(result)).toEqual(["pinselstrich", "postbote"]);
    expect(result.total).toBe(2);
    expect(entries.filter((entry) => isEstablished(entry, "2026-12-21")).map((entry) => entry.id)).toEqual([
      "postbote",
      "pinselstrich",
    ]);
    expect(searchCatalog(db, { established: false }).total).toBe(6);
  });

  it("filters by category and sorts", () => {
    const db = loaded();
    expect(ids(searchCatalog(db, { q: "api", category: "development", sort: "popular" }))).toEqual([
      "rohrpost",
      "postbote",
    ]);
    expect(ids(searchCatalog(db, { sort: "updated", limit: 2 }))).toEqual(["kapitaen", "notizkiste"]);
    expect(ids(searchCatalog(db, { sort: "name", limit: 2 }))).toEqual(["apfelmus", "kapitaen"]);
    expect(ids(searchCatalog(db, { sort: "updated" })).at(-1)).toBe("apfelmus");
  });

  it("sorts new repositories first, and trending by stars per day among recent releases", () => {
    const db = loaded();
    expect(ids(searchCatalog(db, { sort: "new" }))).toEqual([
      "kapitaen",
      "postbote",
      "notizkiste",
      "rohrpost",
      "pinselstrich",
      "apfelmus",
    ]);
    // On 2026-12-21: Kapitän 400 stars in 31 days beats Postbote 900 in 111; Pinselstrich, last released in
    // October, and Apfelmus, never released, follow by stars
    expect(ids(searchCatalog(db, { sort: "trending" }, "2026-12-21"))).toEqual([
      "kapitaen",
      "postbote",
      "notizkiste",
      "rohrpost",
      "pinselstrich",
      "apfelmus",
    ]);
    // A year later nothing is recent: the order falls back to stars per day
    expect(ids(searchCatalog(db, { sort: "trending" }, "2027-12-21")).slice(0, 2)).toEqual([
      "postbote",
      "kapitaen",
    ]);
  });

  it("pages", () => {
    const result = searchCatalog(loaded(), { sort: "popular", limit: 2, offset: 2 });
    expect(result.total).toBe(6);
    expect(ids(result)).toEqual(["notizkiste", "postbote"]);
  });

  it("gets one entry by id or repository", () => {
    const db = loaded();
    expect(getEntry(db, "kapitaen")?.name).toBe("Kapitän");
    expect(findByRepo(db, "SEEFAHRT/Kapitaen")?.id).toBe("kapitaen");
    expect(getEntry(db, "missing")).toBeUndefined();
  });

  it("counts per category", () => {
    expect(categoryCounts(loaded())).toMatchObject({ development: 2, games: 1 });
  });
});

describe("a newer catalog", () => {
  it("waits for another process that writes, instead of failing", async () => {
    const file = join(mkdtempSync(join(tmpdir(), "imageladen-store-")), "a.db");
    const db = openDatabase(file);
    syncCatalog(db, sampleCatalog, "test");
    const writer = `const { openDatabase } = await import(${JSON.stringify(join(import.meta.dirname, "../db/client.ts"))});
      const db = openDatabase(${JSON.stringify(file)}).$client;
      console.log("ready");
      for (const end = Date.now() + 1500; Date.now() < end; Bun.sleepSync(1))
        db.run("INSERT OR REPLACE INTO settings (key, value) VALUES ('x', '" + Date.now() + "')");`;
    const other = Bun.spawn([process.execPath, "-e", writer], { stdout: "pipe" });
    await other.stdout.getReader().read();
    // Long enough between reading and writing for the other to come in between
    const entries = Array.from({ length: 3000 }, (_, index) => ({
      ...(sampleCatalog.entries[0] as (typeof sampleCatalog.entries)[number]),
      id: `app-${index}`,
    }));
    for (const generatedAt of ["1", "2", "3", "4"])
      expect(syncCatalog(db, { ...sampleCatalog, generatedAt, entries }, "test")).toBe(true);
    other.kill();
    await other.exited;
  });

  it("changes only what differs, in the table and in the full-text index", () => {
    const db = openDatabase(":memory:");
    syncCatalog(db, sampleCatalog, "file:///a.json");
    const [first, second, third, ...rest] = sampleCatalog.entries;
    if (!first || !second || !third) throw new Error("the sample is too small");
    const entries = [
      { ...first, stars: first.stars + 1 },
      { ...second, summary: "Zebrastreifen everywhere" },
      { ...third, id: "brand-new", name: "Brandneu", repo: "someone/brandneu" },
      ...rest,
    ];
    const indexed = () =>
      db.$client.query<{ id: string; rowid: number }, []>("SELECT id, rowid FROM catalog_fts").all();
    const before = new Map(indexed().map((row) => [row.id, row.rowid]));
    syncCatalog(db, { ...sampleCatalog, generatedAt: "2027-01-01T00:00:00Z", entries }, "file:///a.json");
    expect(getEntry(db, first.id)?.stars).toBe(first.stars + 1);
    expect(getEntry(db, third.id)).toBeUndefined();
    expect(searchCatalog(db, { q: "zebrastreifen" }).entries.map((entry) => entry.id)).toEqual([second.id]);
    expect(searchCatalog(db, { q: "brandneu" }).total).toBe(1);
    expect(indexed()).toHaveLength(entries.length);
    // Not written again for a star more
    expect(indexed().find((row) => row.id === first.id)?.rowid).toBe(before.get(first.id));
  });
});
