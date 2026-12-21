import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import type { InstalledApp, Progress } from "../../../shared/installed.ts";
import { sampleCatalog } from "../../catalog/testing.ts";
import { appImage, binary, DOWNLOAD, RELEASES, release } from "../../cli/testing.ts";
import { createContext } from "../../context.ts";
import { fakeFetcher } from "../../github/testing.ts";
import { createApp } from "../app.ts";

function setup(releases = [release("v1.2.0"), release("v1.1.0")]) {
  const home = mkdtempSync(join(tmpdir(), "imageladen-home-"));
  writeFileSync(join(home, "catalog.json"), JSON.stringify(sampleCatalog));
  const { fetcher } = fakeFetcher({
    [RELEASES]: { body: JSON.stringify(releases) },
    [`${DOWNLOAD}/v1.2.0/k.AppImage`]: binary(appImage),
    [`${DOWNLOAD}/v1.1.0/k.AppImage`]: binary(appImage),
  });
  const ctx = createContext({
    env: { HOME: home, IMAGELADEN_CATALOG: join(home, "catalog.json") },
    fetcher: fetcher as typeof fetch,
  });
  const app = createApp({ token: "t", port: 47003, ctx });
  const headers = { host: "127.0.0.1:47003", authorization: "Bearer t", "content-type": "application/json" };
  const request = (path: string, init: RequestInit = {}) => app.request(path, { ...init, headers });
  const post = (path: string, body: unknown = {}) =>
    request(path, { method: "POST", body: JSON.stringify(body) });
  const installed = async () => ((await (await request("/api/installed")).json()) as InstalledApp[])[0];
  return { request, post, installed };
}

async function done(request: (path: string) => Promise<Response> | Response, version: string) {
  for (let attempt = 0; attempt < 100; attempt++) {
    const jobs = (await (await request("/api/jobs")).json()) as Progress[];
    const job = jobs.find((item) => item.app === "kapitaen");
    if (job?.phase === "error") throw new Error(job.code);
    if (job?.phase === "done" && job.version === version) return job;
    await Bun.sleep(20);
  }
  throw new Error(`not done: ${version}`);
}

describe("updates API", () => {
  it("checks, updates in the background, switches back from disk, pins and sets the mode", async () => {
    const { request, post, installed } = setup();
    expect((await post("/api/installed", { app: "kapitaen", version: "v1.1.0" })).status).toBe(202);
    await done(request, "v1.1.0");

    const checked = await post("/api/updates/check", { force: true });
    expect(await checked.json()).toEqual([
      { app: "kapitaen", current: "v1.1.0", latest: "v1.2.0", available: true, pinned: false },
    ]);

    const updating = await post("/api/installed/kapitaen/update");
    expect(updating.status).toBe(202);
    expect(await updating.json()).toEqual({ app: "kapitaen", version: "v1.2.0" });
    await done(request, "v1.2.0");
    expect(await installed()).toMatchObject({ activeVersion: "v1.2.0", latestVersion: "v1.2.0" });

    const back = await post("/api/installed/kapitaen/version", { version: "v1.1.0", pin: true });
    expect(back.status).toBe(200);
    const app = await installed();
    expect(app?.activeVersion).toBe("v1.1.0");
    expect(app?.versions.filter((item) => item.pinned).map((item) => item.version)).toEqual(["v1.1.0"]);

    const pinned = await post("/api/installed/kapitaen/update");
    expect(pinned.status).toBe(409);
    expect(await pinned.json()).toMatchObject({ code: "pinned" });
    expect(await (await post("/api/updates")).json()).toEqual({ apps: [] });

    const mode = await request("/api/installed/kapitaen", {
      method: "PATCH",
      body: JSON.stringify({ mode: "manual" }),
    });
    expect(await mode.json()).toMatchObject({ mode: "manual" });
    expect(
      (await request("/api/installed/kapitaen", { method: "PATCH", body: JSON.stringify({ mode: "x" }) }))
        .status,
    ).toBe(400);
  });

  it("answers an up-to-date app and unknown apps", async () => {
    const { request, post } = setup();
    expect((await post("/api/installed/kapitaen/update")).status).toBe(404);
    expect((await post("/api/installed/kapitaen/version", { version: "v1" })).status).toBe(404);
    await post("/api/installed", { app: "kapitaen" });
    await done(request, "v1.2.0");
    const update = await post("/api/installed/kapitaen/update");
    expect(update.status).toBe(200);
    expect(await update.json()).toEqual({ app: "kapitaen", version: null });
    expect((await post("/api/installed/kapitaen/version", {})).status).toBe(400);
  });

  it("downloads a version that is not on disk as a job", async () => {
    const { request, post, installed } = setup();
    await post("/api/installed", { app: "kapitaen" });
    await done(request, "v1.2.0");
    const switched = await post("/api/installed/kapitaen/version", { version: "v1.1.0" });
    expect(switched.status).toBe(202);
    await done(request, "v1.1.0");
    expect((await installed())?.versions.map((item) => item.version).sort()).toEqual(["v1.1.0", "v1.2.0"]);
  });

  it("answers several files with the candidates and updates with the one chosen, remembering it", async () => {
    // v1.2.0 offers two builds, neither named like the installed `Kapitaen-v1.1.0-x86_64.AppImage`
    const [plain] = release("v1.2.0").assets;
    if (!plain) throw new Error("fixture missing");
    const builds = ["lto", "pgo"].map((build) => ({
      ...plain,
      name: `Kapitaen-v1.2.0-x86_64-${build}.AppImage`,
    }));
    const { request, post, installed } = setup([release("v1.2.0", { assets: builds }), release("v1.1.0")]);
    await post("/api/installed", { app: "kapitaen", version: "v1.1.0" });
    await done(request, "v1.1.0");
    await post("/api/updates/check", { force: true });

    const asked = await post("/api/installed/kapitaen/update");
    expect(asked.status).toBe(409);
    expect(await asked.json()).toEqual({
      code: "ambiguous_asset",
      params: { version: "v1.2.0" },
      candidates: builds.map(({ name, size }) => ({ name, size })),
    });
    const switching = await post("/api/installed/kapitaen/version", { version: "v1.2.0" });
    expect(await switching.json()).toMatchObject({ code: "ambiguous_asset" });

    const chosen = await post("/api/installed/kapitaen/update", {
      asset: "Kapitaen-v1.2.0-x86_64-pgo.AppImage",
    });
    expect(chosen.status).toBe(202);
    await done(request, "v1.2.0");
    expect(await installed()).toMatchObject({
      activeVersion: "v1.2.0",
      assetChoice: "kapitaen-{version}-x86_64-pgo.appimage",
    });
  });
});
