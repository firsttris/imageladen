import { describe, expect, it } from "vitest";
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

  it("takes FTS syntax in the input as text", () => {
    expect(ftsQuery('api" OR *')).toBe('"api"* "or"*');
    expect(ftsQuery("  ")).toBeUndefined();
    expect(() => searchCatalog(loaded(), { q: 'NEAR("a" "b")' })).not.toThrow();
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
