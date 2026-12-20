import { Database } from "bun:sqlite";
import { describe, expect, it } from "vitest";
import { migrate, openDatabase } from "./client.ts";
import { settings } from "./schema.ts";

describe("database", () => {
  it("applies each migration once", () => {
    const sqlite = new Database(":memory:");
    const all = [
      {
        tag: "0000_a",
        sql: "CREATE TABLE a (x INTEGER);--> statement-breakpoint\nCREATE TABLE b (y INTEGER);",
      },
    ];
    expect(migrate(sqlite, all)).toEqual(["0000_a"]);
    expect(migrate(sqlite, all)).toEqual([]);
  });

  it("opens a migrated database", () => {
    const db = openDatabase(":memory:");
    db.insert(settings).values({ key: "k", value: "1" }).run();
    expect(db.select().from(settings).all()).toEqual([{ key: "k", value: "1" }]);
  });
});
