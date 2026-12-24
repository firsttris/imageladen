import { Database } from "bun:sqlite";
import { chmodSync, closeSync, existsSync, mkdirSync, openSync } from "node:fs";
import { dirname } from "node:path";
import { drizzle } from "drizzle-orm/bun-sqlite";
import { migrations } from "./migrations.gen.ts";
import * as schema from "./schema.ts";

export type Migration = { tag: string; sql: string };
export type Db = ReturnType<typeof openDatabase>;

/**
 * Applies the migrations not yet applied, each in a transaction of its own. The transaction takes the write lock
 * first and then looks whether the migration is still missing: the service and the command line may both open a new
 * database at the same moment.
 */
export function migrate(sqlite: Database, all: Migration[] = migrations): string[] {
  sqlite.run("CREATE TABLE IF NOT EXISTS _migrations (tag TEXT PRIMARY KEY, applied_at INTEGER NOT NULL)");
  const isApplied = (tag: string) =>
    sqlite.query<{ tag: string }, [string]>("SELECT tag FROM _migrations WHERE tag = ?").get(tag) !== null;
  const apply = sqlite.transaction(({ tag, sql }: Migration): boolean => {
    if (isApplied(tag)) return false;
    for (const statement of sql.split("--> statement-breakpoint")) {
      if (statement.trim() !== "") sqlite.run(statement);
    }
    sqlite.run("INSERT INTO _migrations (tag, applied_at) VALUES (?, ?)", [tag, Date.now()]);
    return true;
  });
  return all
    .filter(({ tag }) => !isApplied(tag))
    .filter((migration) => apply.immediate(migration))
    .map(({ tag }) => tag);
}

/** How long a write waits for another process (the daily check, the command line) before it fails as locked */
const BUSY_TIMEOUT_MS = 5000;

/**
 * Only the user may read the database: it holds the GitHub token. SQLite gives its `-wal` and `-shm` files the
 * mode of the database; those an earlier version left readable are closed as well. They go away when the last process
 * closes the database, so one may be gone at any moment.
 */
function makePrivate(path: string): void {
  if (!existsSync(path)) closeSync(openSync(path, "a", 0o600));
  for (const file of [path, `${path}-wal`, `${path}-shm`]) {
    try {
      chmodSync(file, 0o600);
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
    }
  }
}

/**
 * Switches to the write-ahead log. SQLite answers "locked" to this at once, without the busy timeout, when another
 * process opens the same new database, so it is tried again; once switched the database stays that way.
 */
function enableWriteAheadLog(sqlite: Database, deadline = Date.now() + BUSY_TIMEOUT_MS): void {
  try {
    sqlite.run("PRAGMA journal_mode = WAL");
  } catch (error) {
    if (!(error as { code?: string }).code?.startsWith("SQLITE_BUSY") || Date.now() > deadline) throw error;
    Bun.sleepSync(20);
    enableWriteAheadLog(sqlite, deadline);
  }
}

/** Opens (and creates) the database at a path, or in memory with ":memory:", migrated to the current schema */
export function openDatabase(path: string) {
  if (path !== ":memory:") {
    mkdirSync(dirname(path), { recursive: true });
    makePrivate(path);
  }
  const sqlite = new Database(path, { create: true });
  sqlite.run(`PRAGMA busy_timeout = ${BUSY_TIMEOUT_MS}`);
  enableWriteAheadLog(sqlite);
  sqlite.run("PRAGMA foreign_keys = ON");
  migrate(sqlite);
  return drizzle({ client: sqlite, schema });
}
