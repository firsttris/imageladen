import { Database } from "bun:sqlite";
import { mkdirSync } from "node:fs";
import { dirname } from "node:path";
import { drizzle } from "drizzle-orm/bun-sqlite";
import { migrations } from "./migrations.gen.ts";
import * as schema from "./schema.ts";

export type Migration = { tag: string; sql: string };
export type Db = ReturnType<typeof openDatabase>;

/** Applies the migrations not yet applied, each in a transaction of its own */
export function migrate(sqlite: Database, all: Migration[] = migrations): string[] {
  sqlite.run("CREATE TABLE IF NOT EXISTS _migrations (tag TEXT PRIMARY KEY, applied_at INTEGER NOT NULL)");
  const applied = new Set(
    sqlite
      .query<{ tag: string }, []>("SELECT tag FROM _migrations")
      .all()
      .map((row) => row.tag),
  );
  const pending = all.filter((migration) => !applied.has(migration.tag));
  for (const { tag, sql } of pending) {
    sqlite.transaction(() => {
      for (const statement of sql.split("--> statement-breakpoint")) {
        if (statement.trim() !== "") sqlite.run(statement);
      }
      sqlite.run("INSERT INTO _migrations (tag, applied_at) VALUES (?, ?)", [tag, Date.now()]);
    })();
  }
  return pending.map((migration) => migration.tag);
}

/** Opens (and creates) the database at a path, or in memory with ":memory:", migrated to the current schema */
export function openDatabase(path: string) {
  if (path !== ":memory:") mkdirSync(dirname(path), { recursive: true });
  const sqlite = new Database(path, { create: true });
  sqlite.run("PRAGMA journal_mode = WAL");
  sqlite.run("PRAGMA foreign_keys = ON");
  migrate(sqlite);
  return drizzle({ client: sqlite, schema });
}
