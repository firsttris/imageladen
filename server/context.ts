import type { CatalogContext } from "./catalog/index.ts";
import { type Db, openDatabase } from "./db/client.ts";
import { createGithubContext, type GithubContext } from "./github/index.ts";
import { type Paths, resolvePaths } from "./paths.ts";
import { type Runner, runCommand } from "./system.ts";

/**
 * What the service and the command line share: paths, the database, the catalog, GitHub, the environment and
 * the way to run the desktop's programs
 */
export type Context = {
  paths: Paths;
  db: Db;
  catalog: CatalogContext;
  github: GithubContext;
  env: Record<string, string | undefined>;
  run: Runner;
};

export type ContextOptions = {
  env?: Record<string, string | undefined>;
  snapshot?: string;
  fetcher?: typeof fetch;
  run?: Runner;
};

export function createContext({
  env = process.env,
  snapshot,
  fetcher,
  run = runCommand,
}: ContextOptions = {}): Context {
  const paths = resolvePaths(env);
  const db = openDatabase(paths.database);
  return {
    paths,
    db,
    catalog: { db, cacheDir: paths.data, location: env.IMAGELADEN_CATALOG || undefined, snapshot, fetcher },
    github: createGithubContext(db, env, fetcher),
    env,
    run,
  };
}
