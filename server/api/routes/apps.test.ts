import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { downloadInfoSchema } from "../../../shared/github.ts";
import { sampleCatalog } from "../../catalog/testing.ts";
import { createContext } from "../../context.ts";
import { apiRelease, fakeFetcher, type Route } from "../../github/testing.ts";
import { createApp } from "../app.ts";

const API = "https://api.github.com/repos/seefahrt/kapitaen/releases?per_page=20";
const README = "https://raw.githubusercontent.com/seefahrt/kapitaen/main/README.md";

const appWith = (routes: Record<string, Route>) => {
  const home = mkdtempSync(join(tmpdir(), "imageladen-home-"));
  writeFileSync(join(home, "catalog.json"), JSON.stringify(sampleCatalog));
  const { fetcher } = fakeFetcher(routes);
  const ctx = createContext({
    env: { HOME: home, IMAGELADEN_CATALOG: join(home, "catalog.json") },
    fetcher: fetcher as typeof fetch,
  });
  const app = createApp({ token: "t", port: 47001, ctx });
  return (path: string) =>
    app.request(path, { headers: { host: "127.0.0.1:47001", authorization: "Bearer t" } });
};

describe("GET /api/apps/:id/readme", () => {
  it("returns the rendered README", async () => {
    const get = appWith({ [README]: { body: "# Kapitän\n\nAhoy" } });
    const res = await get("/api/apps/kapitaen/readme");
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({ html: expect.stringContaining("Ahoy"), images: [] });
  });

  it("is 404 for an app outside the catalog", async () => {
    expect((await appWith({})("/api/apps/nope/readme")).status).toBe(404);
  });

  it("is 502 with a reason when GitHub fails and nothing is cached", async () => {
    const res = await appWith({ [README]: { status: 500 } })("/api/apps/kapitaen/readme");
    expect(res.status).toBe(502);
    expect(await res.json()).toEqual({ code: "github_unavailable", params: { reason: "HTTP 500" } });
  });
});

describe("GET /api/apps/:id/releases", () => {
  it("returns the releases", async () => {
    const res = await appWith({ [API]: { body: JSON.stringify([apiRelease("v1.0.0")]) } })(
      "/api/apps/kapitaen/releases",
    );
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({ source: "api", releases: [{ tag: "v1.0.0" }] });
  });

  it("is 429 with the reset time when the rate limit is used up and no feed answers", async () => {
    const res = await appWith({
      [API]: { status: 403, headers: { "x-ratelimit-remaining": "0", "x-ratelimit-reset": "1798000000" } },
    })("/api/apps/kapitaen/releases");
    expect(res.status).toBe(429);
    expect(await res.json()).toEqual({
      code: "rate_limited",
      params: { reset: new Date(1798000000 * 1000).toISOString() },
    });
  });
});

describe("GET /api/apps/:id/download", () => {
  it("tells the size of the newest release's file and whether it has a checksum", async () => {
    const release = apiRelease("v1.0.0");
    const res = await appWith({ [API]: { body: JSON.stringify([release]) } })("/api/apps/kapitaen/download");
    expect(res.status).toBe(200);
    const info = downloadInfoSchema.parse(await res.json());
    expect(info.version).toBe("v1.0.0");
    expect(info.files).toHaveLength(1);
  });

  it("is 404 without an AppImage, and 429 when only the feed answers, which lists no files", async () => {
    const none = await appWith({ [API]: { body: "[]" } })("/api/apps/kapitaen/download");
    expect([none.status, await none.json()]).toEqual([404, { code: "no_release" }]);
    const limited = await appWith({
      [API]: { status: 403, headers: { "x-ratelimit-remaining": "0" } },
      "https://github.com/seefahrt/kapitaen/releases.atom": { body: "<feed></feed>" },
    })("/api/apps/kapitaen/download");
    expect(limited.status).toBe(429);
  });
});
