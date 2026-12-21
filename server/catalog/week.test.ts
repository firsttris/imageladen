import { describe, expect, it } from "vitest";
import type { Catalog, CatalogEntry } from "../../shared/catalog.ts";
import { isoWeek, pickForWeek } from "../../shared/week.ts";
import { openDatabase } from "../db/client.ts";
import { syncCatalog } from "./store.ts";
import { sampleCatalog } from "./testing.ts";
import { appOfTheWeek } from "./week.ts";

const day = (text: string) => new Date(`${text}T12:00:00Z`);

/** The sample catalog with some entries changed, loaded into a database of its own */
function catalogWith(changes: Record<string, Partial<CatalogEntry>>) {
  const db = openDatabase(":memory:");
  const catalog: Catalog = {
    ...sampleCatalog,
    entries: sampleCatalog.entries.map((entry) => ({ ...entry, ...changes[entry.id] })),
  };
  syncCatalog(db, catalog, "test");
  return db;
}

const worthShowing = { stars: 5000, lastRelease: "2026-12-01", screenshot: "shots/x.png" };

describe("app of the week", () => {
  it("names ISO weeks, the year going by the week's Thursday", () => {
    expect(isoWeek(day("2026-12-21"))).toEqual({
      week: "2026-W52",
      monday: new Date("2026-12-21T00:00:00Z"),
    });
    expect(isoWeek(day("2026-12-27")).week).toBe("2026-W52");
    expect(isoWeek(day("2027-01-01")).week).toBe("2026-W53");
    expect(isoWeek(day("2021-01-03")).week).toBe("2020-W53");
    expect(isoWeek(day("2026-01-01")).week).toBe("2026-W01");
  });

  it("picks the same app all week, another one in other weeks, and keeps it when another app comes or goes", () => {
    const apps = Array.from({ length: 30 }, (_, index) => ({ id: `app-${index}` }));
    const pick = pickForWeek(apps, "2026-W52");
    expect(pickForWeek(apps.toReversed(), "2026-W52")).toEqual(pick);
    // Another app leaving keeps the pick; one coming either wins or keeps it too
    expect(
      pickForWeek(
        apps.filter((app) => app.id !== "app-0" || app === pick),
        "2026-W52",
      ),
    ).toEqual(pick);
    expect(["new", pick?.id]).toContain(pickForWeek([...apps, { id: "new" }], "2026-W52")?.id);
    const weeks = new Set(
      Array.from({ length: 20 }, (_, week) => pickForWeek(apps, `2027-W${week + 10}`)?.id),
    );
    expect(weeks.size).toBeGreaterThan(5);
    expect(pickForWeek([], "2026-W52")).toBeUndefined();
  });

  it("chooses among apps with a screenshot, enough stars and a recent release, never an archived one", () => {
    const db = catalogWith({
      rohrpost: worthShowing,
      pinselstrich: { ...worthShowing, screenshot: undefined },
      notizkiste: { ...worthShowing, lastRelease: "2026-08-01" },
      kapitaen: { ...worthShowing, stars: 999 },
      apfelmus: { ...worthShowing, archived: true },
    });
    for (const date of ["2026-12-21", "2026-12-27", "2027-01-04", "2027-02-15"])
      expect(appOfTheWeek(db, day(date))?.id).toBe("rohrpost");
  });

  it("counts the 90 days from the week's Monday, so a release aging out midweek changes nothing", () => {
    // 2026-12-21 is a Monday; 90 days before is 2026-09-22
    const db = catalogWith({ rohrpost: { ...worthShowing, lastRelease: "2026-09-22" } });
    expect(appOfTheWeek(db, day("2026-12-21"))?.id).toBe("rohrpost");
    expect(appOfTheWeek(db, day("2026-12-27"))?.id).toBe("rohrpost");
  });

  it("falls back to the apps with the most stars when none fits, so the page always has one", () => {
    const db = catalogWith({ apfelmus: { archived: true } });
    const monday = appOfTheWeek(db, day("2026-12-21"));
    expect(monday).toBeDefined();
    expect(monday?.id).not.toBe("apfelmus");
    expect(appOfTheWeek(db, day("2026-12-27"))?.id).toBe(monday?.id);
  });
});
