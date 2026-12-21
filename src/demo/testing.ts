import { sampleCatalog } from "../../server/catalog/testing.ts";
import { apiRelease, fakeFetcher } from "../../server/github/testing.ts";
import type { InstalledApp, Progress } from "../../shared/installed.ts";
import { demoApp } from "./app.ts";
import { demoGithub } from "./github.ts";
import { createDemoJobs } from "./jobs.ts";
import { createStore } from "./store.ts";

const RELEASES = "https://api.github.com/repos/example/postbote/releases?per_page=20";

/** A file of a release of the sample app `postbote`, in GitHub's shape */
export const postboteAsset = (name: string, tag: string) => ({
  name,
  size: 1,
  browser_download_url: `https://github.com/example/postbote/releases/download/${tag}/${name}`,
  digest: null,
});

/**
 * The demo's API over the sample catalog and a fake GitHub; jobs finish at once. `releases` are tags or GitHub's
 * release objects, `stored` what the browser's storage holds at the start.
 */
export function demo(releases: (string | object)[] = ["v1.0.0"], stored?: string) {
  const { fetcher } = fakeFetcher({
    [RELEASES]: {
      body: JSON.stringify(
        releases.map((release) => (typeof release === "string" ? apiRelease(release) : release)),
      ),
    },
  });
  const memory = new Map<string, string>(stored === undefined ? [] : [["imageladen.demo", stored]]);
  const storage = {
    getItem: (key: string) => memory.get(key) ?? null,
    setItem: (key: string, value: string) => void memory.set(key, value),
  };
  const jobs = createDemoJobs(0);
  const downloads: string[] = [];
  const events: Progress[] = [];
  jobs.subscribe((progress) => events.push(progress));
  const app = demoApp({
    catalog: async () => ({ entries: sampleCatalog.entries, featured: { collections: [] } }),
    github: demoGithub(fetcher as typeof fetch),
    store: createStore(storage),
    jobs,
    download: (url) => downloads.push(url),
    now: () => new Date("2026-12-21T10:00:00Z"),
  });
  const call = async (method: string, path: string, body?: unknown) => {
    const res = await app.request(`/api${path}`, {
      method,
      ...(body === undefined
        ? {}
        : { body: JSON.stringify(body), headers: { "content-type": "application/json" } }),
    });
    return { status: res.status, body: (await res.json()) as Record<string, unknown> };
  };
  const done = (id: string) =>
    new Promise<void>((resolve) => {
      const stop = jobs.subscribe((progress) => {
        if (progress.app === id && progress.phase === "done") {
          stop();
          resolve();
        }
      });
    });
  const installed = async () => (await call("GET", "/installed")).body as unknown as InstalledApp[];
  /** Installs `postbote` and waits for the job */
  const install = async (request: { version?: string; asset?: string } = {}) => {
    const finished = done("postbote");
    const answer = await call("POST", "/installed", { app: "postbote", ...request });
    if (answer.status === 202) await finished;
    return answer;
  };
  return { call, done, downloads, events, installed, install };
}
