import { Database } from "bun:sqlite";
import { chmodSync, existsSync, mkdtempSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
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

  const newPath = () => join(mkdtempSync(join(tmpdir(), "imageladen-db-")), "imageladen.db");
  const modeOf = (file: string) => statSync(file).mode & 0o777;

  it("is readable for the user only, also one an earlier version made", () => {
    const path = newPath();
    openDatabase(path).insert(settings).values({ key: "githubToken", value: "x" }).run();
    const files = [path, `${path}-wal`, `${path}-shm`].filter((file) => existsSync(file));
    expect(files.map(modeOf)).toEqual(files.map(() => 0o600));
    for (const file of files) chmodSync(file, 0o644);
    openDatabase(path);
    expect(files.map(modeOf)).toEqual(files.map(() => 0o600));
  });

  it("waits while another process writes instead of failing as locked", async () => {
    const path = newPath();
    const db = openDatabase(path);
    const writer = Bun.spawn(
      [
        process.execPath,
        "-e",
        `const { Database } = require("bun:sqlite");
         const db = new Database(${JSON.stringify(path)});
         db.run("BEGIN IMMEDIATE");
         console.log("locked");
         setTimeout(() => db.run("COMMIT"), 500);`,
      ],
      { stdout: "pipe" },
    );
    await writer.stdout.getReader().read();
    db.insert(settings).values({ key: "k", value: "1" }).run();
    expect(db.select().from(settings).all()).toEqual([{ key: "k", value: "1" }]);
    await writer.exited;
  });

  it("migrates once when several processes open a new database at the same moment", async () => {
    const path = newPath();
    const script = `require(${JSON.stringify(join(import.meta.dirname, "client.ts"))}).openDatabase(${JSON.stringify(path)})`;
    const runs = Array.from({ length: 4 }, () => Bun.spawn([process.execPath, "-e", script]));
    expect(await Promise.all(runs.map((run) => run.exited))).toEqual([0, 0, 0, 0]);
  });
});
