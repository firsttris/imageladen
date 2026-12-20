import type { CatalogContext } from "./catalog/index.ts";
import { type Db, openDatabase } from "./db/client.ts";
import { createGithubContext, type GithubContext } from "./github/index.ts";
import { type Paths, resolvePaths } from "./paths.ts";

/** What the service and the command line share: paths, the database, the catalog and GitHub */
export type Context = { paths: Paths; db: Db; catalog: CatalogContext; github: GithubContext };

export type ContextOptions = {
  env?: Record<string, string | undefined>;
  snapshot?: string;
  fetcher?: typeof fetch;
};

export function createContext({ env = process.env, snapshot, fetcher }: ContextOptions = {}): Context {
  const paths = resolvePaths(env);
  const db = openDatabase(paths.database);
  return {
    paths,
    db,
    catalog: { db, cacheDir: paths.data, location: env.IMAGELADEN_CATALOG || undefined, snapshot, fetcher },
    github: createGithubContext(db, env, fetcher),
  };
}
