import { describe, expect, it } from "vitest";
import { searchCatalog, categoryCounts as serviceCounts, syncCatalog } from "../../server/catalog/store.ts";
import { sampleCatalog } from "../../server/catalog/testing.ts";
import { openDatabase } from "../../server/db/client.ts";
import type { SearchQuery } from "../../shared/catalog.ts";
import { categoryCounts, searchEntries } from "./search.ts";

/** The demo searches like the service: the same catalog, the same queries, the same answers */
const db = openDatabase(":memory:");
syncCatalog(db, sampleCatalog, "file:///catalog.json");
const today = "2026-12-21";
const ids = (query: SearchQuery, search: typeof searchEntries | "service") =>
  (search === "service"
    ? searchCatalog(db, query, today)
    : searchEntries(sampleCatalog.entries, query, today)
  ).entries.map((entry) => entry.id);

describe("searchEntries", () => {
  it.each(["popular", "updated", "name", "new", "trending"] as const)(
    "orders by %s as the service does",
    (sort) => {
      expect(ids({ sort }, searchEntries)).toEqual(ids({ sort }, "service"));
      expect(ids({ sort, established: true }, searchEntries)).toEqual(
        ids({ sort, established: true }, "service"),
      );
      expect(ids({ sort, category: "development" }, searchEntries)).toEqual(
        ids({ sort, category: "development" }, "service"),
      );
    },
  );

  it.each([
    "api",
    "post",
    "api client",
    "rest graph",
    "nothing-like-this",
    "spiele",
    "markdwon notes",
    "notizkitse",
  ])("finds the same apps for %s", (q) => {
    expect(ids({ q }, searchEntries).toSorted()).toEqual(ids({ q }, "service").toSorted());
  });

  it("puts a match in the name before one in the description", () => {
    const found = ids({ q: "post" }, searchEntries);
    expect(found[0]).toBe("postbote");
  });

  it("pages like the service", () => {
    expect(searchEntries(sampleCatalog.entries, { limit: 2, offset: 1 }, today)).toEqual(
      searchCatalog(db, { limit: 2, offset: 1 }, today),
    );
  });

  it("counts the apps per category", () => {
    expect(categoryCounts(sampleCatalog.entries)).toEqual(serviceCounts(db));
  });
});
