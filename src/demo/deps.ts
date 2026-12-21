import type { GithubContext } from "../../server/github/context.ts";
import type { DemoCatalog } from "./catalog.ts";
import type { DemoJobs } from "./jobs.ts";
import type { Store } from "./store.ts";

/** What the demo's API works with; passed in, so the tests run it without a browser or network */
export type DemoDeps = {
  catalog: () => Promise<DemoCatalog>;
  github: GithubContext;
  store: Store;
  jobs: DemoJobs;
  /** Hands a file to the browser's downloads */
  download: (url: string) => void;
  now: () => Date;
};

export const notInDemo = { code: "not_in_demo" } as const;
