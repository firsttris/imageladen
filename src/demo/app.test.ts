import { describe, expect, it } from "vitest";
import { sampleCatalog } from "../../server/catalog/testing.ts";
import { apiRelease, fakeFetcher } from "../../server/github/testing.ts";
import type { InstalledApp, Progress } from "../../shared/installed.ts";
import { demoApp } from "./app.ts";
import { demoGithub } from "./github.ts";
import { createDemoJobs } from "./jobs.ts";
import { createStore } from "./store.ts";

const RELEASES = "https://api.github.com/repos/example/postbote/releases?per_page=20";

/** The demo's API over the sample catalog and a fake GitHub; jobs finish at once */
function demo(tags = ["v1.0.0"]) {
  const { fetcher } = fakeFetcher({
    [RELEASES]: { body: JSON.stringify(tags.map((tag) => apiRelease(tag))) },
  });
  const memory = new Map<string, string>();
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
  return { call, done, downloads, events, installed };
}

describe("the demo's API", () => {
  it("searches the catalog", async () => {
    const { call } = demo();
    const { status, body } = await call("GET", "/catalog?q=post");
    expect(status).toBe(200);
    expect((body.entries as { id: string }[])[0]?.id).toBe("postbote");
  });

  it("installs an app: the file goes to the downloads, the app to Installed, with progress on the way", async () => {
    const { call, done, downloads, events, installed } = demo();
    const finished = done("postbote");
    const { status, body } = await call("POST", "/installed", { app: "postbote" });
    expect(status).toBe(202);
    expect(body).toMatchObject({ app: "postbote", version: "v1.0.0" });
    await finished;
    expect(downloads).toEqual([expect.stringContaining("/releases/download/v1.0.0/")]);
    expect(events.map((event) => event.phase)).toEqual(expect.arrayContaining(["download", "setup", "done"]));
    expect(await installed()).toMatchObject([{ id: "postbote", activeVersion: "v1.0.0", mode: "auto" }]);
  });

  it("finds an update, installs it and keeps the previous version to switch back and pin", async () => {
    const { call, done, installed } = demo(["v2.0.0", "v1.0.0"]);
    const first = done("postbote");
    await call("POST", "/installed", { app: "postbote", version: "v1.0.0" });
    await first;
    const checked = await call("POST", "/updates/check", {});
    expect(checked.body).toEqual([
      expect.objectContaining({ app: "postbote", latest: "v2.0.0", available: true }),
    ]);
    const second = done("postbote");
    expect((await call("POST", "/installed/postbote/update", {})).status).toBe(202);
    await second;
    expect((await installed())[0]?.activeVersion).toBe("v2.0.0");
    const back = await call("POST", "/installed/postbote/version", { version: "v1.0.0", pin: true });
    expect(back).toMatchObject({ status: 200, body: { version: "v1.0.0" } });
    const app = (await installed())[0];
    expect(app?.versions.map((version) => [version.version, version.pinned])).toEqual([
      ["v1.0.0", true],
      ["v2.0.0", false],
    ]);
  });

  it("removes an app and changes its update mode", async () => {
    const { call, done, installed } = demo();
    const finished = done("postbote");
    await call("POST", "/installed", { app: "postbote" });
    await finished;
    expect((await call("PATCH", "/installed/postbote", { mode: "notify" })).body).toMatchObject({
      mode: "notify",
    });
    expect((await call("DELETE", "/installed/postbote")).status).toBe(200);
    expect(await installed()).toEqual([]);
  });

  it("answers not_in_demo for what needs the computer", async () => {
    const { call } = demo();
    expect(await call("POST", "/installed/postbote/open", {})).toMatchObject({
      status: 409,
      body: { code: "not_in_demo" },
    });
    expect((await call("POST", "/scan/adopt", { path: "/x" })).body).toEqual({ code: "not_in_demo" });
    expect((await call("PUT", "/settings", { githubToken: "x" })).body).toEqual({ code: "not_in_demo" });
    expect((await call("POST", "/self/restart")).body).toEqual({ code: "not_in_demo" });
  });

  it("keeps the settings the demo can keep", async () => {
    const { call } = demo();
    expect((await call("PUT", "/settings", { defaultMode: "manual" })).body).toMatchObject({
      defaultMode: "manual",
    });
    expect((await call("GET", "/settings")).body).toMatchObject({
      defaultMode: "manual",
      home: "/home/demo",
    });
  });

  it("installs only apps of the catalog", async () => {
    const { call } = demo();
    expect((await call("POST", "/installed", { app: "unknown" })).body).toEqual({ code: "not_in_demo" });
  });
});
