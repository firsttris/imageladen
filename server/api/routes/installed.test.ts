import { existsSync, mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import type { Progress } from "../../../shared/installed.ts";
import { sampleCatalog } from "../../catalog/testing.ts";
import { createContext } from "../../context.ts";
import { apiRelease, fakeFetcher } from "../../github/testing.ts";
import { fakeAppImage, sha256Of } from "../../installer/testing.ts";
import { createApp } from "../app.ts";

const appImage = fakeAppImage({
  files: { "k.desktop": "[Desktop Entry]\nType=Application\nName=Captain\nExec=AppRun\n" },
});
const DOWNLOAD = "https://github.com/seefahrt/kapitaen/releases/download/v1.2.0/k.AppImage";

function setup() {
  const home = mkdtempSync(join(tmpdir(), "imageladen-home-"));
  writeFileSync(join(home, "catalog.json"), JSON.stringify(sampleCatalog));
  const release = apiRelease("v1.2.0", {
    assets: [
      {
        name: "Kapitaen-x86_64.AppImage",
        size: appImage.length,
        browser_download_url: DOWNLOAD,
        digest: sha256Of(appImage),
      },
    ],
  });
  const { fetcher } = fakeFetcher({
    "https://api.github.com/repos/seefahrt/kapitaen/releases?per_page=20": {
      body: JSON.stringify([release]),
    },
    [DOWNLOAD]: { body: appImage as unknown as string },
  });
  const ctx = createContext({
    env: { HOME: home, IMAGELADEN_CATALOG: join(home, "catalog.json") },
    fetcher: fetcher as typeof fetch,
  });
  const app = createApp({ token: "t", port: 47002, ctx });
  const headers = { host: "127.0.0.1:47002", authorization: "Bearer t", "content-type": "application/json" };
  const request = (path: string, init: RequestInit = {}) => app.request(path, { ...init, headers });
  return { request, home };
}

async function until(request: (path: string) => Promise<Response> | Response, phase: Progress["phase"]) {
  for (let attempt = 0; attempt < 100; attempt++) {
    const jobs = (await (await request("/api/jobs")).json()) as Progress[];
    const job = jobs.find((item) => item.app === "kapitaen");
    if (job?.phase === phase) return job;
    await Bun.sleep(20);
  }
  throw new Error(`no ${phase}`);
}

describe("installed API", () => {
  it("installs in the background, lists, and removes", async () => {
    const { request, home } = setup();
    const started = await request("/api/installed", {
      method: "POST",
      body: JSON.stringify({ app: "kapitaen" }),
    });
    expect(started.status).toBe(202);
    expect(await started.json()).toMatchObject({ app: "kapitaen", version: "v1.2.0" });
    expect(await until(request, "done")).toMatchObject({ version: "v1.2.0" });
    expect(await (await request("/api/installed")).json()).toMatchObject([
      { id: "kapitaen", activeVersion: "v1.2.0" },
    ]);
    const removed = await request("/api/installed/kapitaen", { method: "DELETE" });
    expect(removed.status).toBe(200);
    expect(existsSync(join(home, "Applications", "kapitaen"))).toBe(false);
    expect((await request("/api/installed/kapitaen", { method: "DELETE" })).status).toBe(404);
  });

  it("answers errors of the plan right away with their code", async () => {
    const { request } = setup();
    const res = await request("/api/installed", {
      method: "POST",
      body: JSON.stringify({ app: "kapitaen", version: "9" }),
    });
    expect(res.status).toBe(404);
    expect(await res.json()).toEqual({ code: "version_not_found", params: { version: "9" } });
    expect((await request("/api/installed", { method: "POST", body: "{}" })).status).toBe(400);
  });

  it("finishes the job when the same version is already installed", async () => {
    const { request } = setup();
    const install = () =>
      request("/api/installed", { method: "POST", body: JSON.stringify({ app: "kapitaen" }) });
    expect((await install()).status).toBe(202);
    await until(request, "done");
    expect((await install()).status).toBe(202);
    expect(await until(request, "done")).toMatchObject({ version: "v1.2.0" });
    expect((await install()).status).toBe(202);
  });

  it("opens only installed apps", async () => {
    const { request } = setup();
    const open = (body: string) => request("/api/installed/kapitaen/open", { method: "POST", body });
    expect((await open("{}")).status).toBe(404);
    expect(await (await open("")).json()).toEqual({ code: "invalid_input" });
  });
});

describe("installed API with an adopted copy of a release", () => {
  it("says the adopted app is updated, and the scan marks a second copy", async () => {
    const { request, home } = setup();
    const downloads = join(home, "Downloads");
    mkdirSync(downloads, { recursive: true });
    writeFileSync(join(downloads, "captain.AppImage"), appImage, { mode: 0o755 });
    writeFileSync(join(downloads, "captain-copy.AppImage"), appImage, { mode: 0o755 });
    const adopt = (path: string) =>
      request("/api/scan/adopt", { method: "POST", body: JSON.stringify({ path: join(downloads, path) }) });
    expect((await adopt("captain.AppImage")).status).toBe(200);

    const scan = (await (await request("/api/scan")).json()) as { name: string; duplicate: unknown }[];
    expect(scan).toMatchObject([
      { name: "captain-copy.AppImage", duplicate: { app: "captain", name: "Captain", version: "unknown" } },
    ]);
    const twice = await adopt("captain-copy.AppImage");
    expect([twice.status, await twice.json()]).toMatchObject([409, { code: "duplicate" }]);

    const started = await request("/api/installed", {
      method: "POST",
      body: JSON.stringify({ app: "kapitaen" }),
    });
    expect(await started.json()).toMatchObject({
      app: "kapitaen",
      version: "v1.2.0",
      recognised: { name: "Captain", version: "v1.2.0" },
    });
    await until(request, "done");
    const installed = (await (await request("/api/installed")).json()) as { id: string }[];
    expect(installed.map((app) => app.id)).toEqual(["kapitaen"]);
  });
});
