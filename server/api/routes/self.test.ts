import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import type { Progress } from "../../../shared/installed.ts";
import { versionInfo } from "../../../shared/version.ts";
import { sampleCatalog } from "../../catalog/testing.ts";
import { createContext } from "../../context.ts";
import { apiRelease, fakeFetcher } from "../../github/testing.ts";
import { fakeAppImage, pngHeader } from "../../installer/testing.ts";
import { setUpSelf } from "../../self/index.ts";
import { createApp } from "../app.ts";

const desktop = readFileSync(new URL("../../../packaging/imageladen.desktop", import.meta.url), "utf8");
const self = fakeAppImage({
  files: { "imageladen.desktop": desktop, "imageladen.png": pngHeader(256) },
  links: { ".DirIcon": "imageladen.png" },
});
const DOWNLOAD = "https://github.com/seefahrt/kapitaen/releases/download/v1.2.0/k.AppImage";

/** Imageladen set up, and a download of another app that does not end until `finish` */
async function setup() {
  const home = mkdtempSync(join(tmpdir(), "imageladen-home-"));
  writeFileSync(join(home, "catalog.json"), JSON.stringify(sampleCatalog));
  const release = apiRelease("v1.2.0", {
    assets: [{ name: "Kapitaen-x86_64.AppImage", size: 1000, browser_download_url: DOWNLOAD }],
  });
  const { fetcher: github } = fakeFetcher({
    "https://api.github.com/repos/seefahrt/kapitaen/releases?per_page=20": {
      body: JSON.stringify([release]),
    },
  });
  let finish = () => {};
  const fetcher = (async (url: string, init?: RequestInit) => {
    if (url !== DOWNLOAD) return github(url, init);
    const body = new ReadableStream({
      start: (controller) => {
        finish = () => controller.error(new Error("stopped"));
      },
    });
    return new Response(body, { headers: { "content-length": "1000" } });
  }) as typeof fetch;
  const ctx = createContext({ env: { HOME: home, IMAGELADEN_CATALOG: join(home, "catalog.json") }, fetcher });
  const download = join(home, "Downloads", "Imageladen-x86_64.AppImage");
  mkdirSync(join(home, "Downloads"), { recursive: true });
  writeFileSync(download, self, { mode: 0o755 });
  await setUpSelf(ctx, download, versionInfo.version);
  const started: string[] = [];
  const exits: true[] = [];
  const restart = {
    launch: async (file: string) => {
      started.push(file);
      return true;
    },
    exit: () => exits.push(true),
  };
  const app = createApp({ token: "t", port: 47003, ctx, restart });
  const headers = { host: "127.0.0.1:47003", authorization: "Bearer t", "content-type": "application/json" };
  const request = (path: string, init: RequestInit = {}) => app.request(path, { ...init, headers });
  return { request, started, exits, finish: () => finish() };
}

async function until(request: (path: string) => Promise<Response> | Response, phase: Progress["phase"]) {
  for (let attempt = 0; attempt < 100; attempt++) {
    const jobs = (await (await request("/api/jobs")).json()) as Progress[];
    if (jobs.find((job) => job.app === "kapitaen")?.phase === phase) return;
    await Bun.sleep(20);
  }
  throw new Error(`no ${phase}`);
}

describe("self API", () => {
  it("restarts into the installed version", async () => {
    const { request, started, exits } = await setup();
    const res = await request("/api/self/restart", { method: "POST" });
    expect(res.status).toBe(202);
    expect(started).toHaveLength(1);
    expect(exits).toHaveLength(1);
  });

  it("refuses the restart while an install runs, which the end of the service would break off", async () => {
    const { request, started, exits, finish } = await setup();
    const install = await request("/api/installed", {
      method: "POST",
      body: JSON.stringify({ app: "kapitaen" }),
    });
    expect(install.status).toBe(202);
    await until(request, "download");
    const res = await request("/api/self/restart", { method: "POST" });
    expect(res.status).toBe(409);
    expect(await res.json()).toMatchObject({ code: "busy" });
    expect(started).toHaveLength(0);
    expect(exits).toHaveLength(0);
    finish();
  });
});
