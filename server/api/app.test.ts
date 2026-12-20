import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { sampleCatalog } from "../catalog/testing.ts";
import { createContext } from "../context.ts";
import { createApp } from "./app.ts";

const home = mkdtempSync(join(tmpdir(), "imageladen-home-"));
writeFileSync(join(home, "catalog.json"), JSON.stringify(sampleCatalog));
writeFileSync(
  join(home, "featured.json"),
  JSON.stringify({ appOfTheWeek: { id: "postbote", text: { en: "x" } }, collections: [] }),
);
const ctx = createContext({ env: { HOME: home, IMAGELADEN_CATALOG: join(home, "catalog.json") } });
const port = 47000;
const app = createApp({ token: "secret", port, ctx });
const host = { host: `127.0.0.1:${port}` };

describe("API security", () => {
  it("answers with the token", async () => {
    const res = await app.request("/api/version", { headers: { ...host, authorization: "Bearer secret" } });
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({ name: "imageladen" });
  });

  it("refuses a request without the token", async () => {
    const res = await app.request("/api/version", { headers: host });
    expect(res.status).toBe(401);
    expect(await res.json()).toEqual({ code: "unauthorized" });
  });

  it("refuses a wrong token", async () => {
    const res = await app.request("/api/version", { headers: { ...host, authorization: "Bearer secreT" } });
    expect(res.status).toBe(401);
  });

  it("refuses a token of the right length with non-ASCII characters as unauthorized", async () => {
    const res = await app.request(`/api/version?token=${encodeURIComponent("secreä")}`, { headers: host });
    expect(res.status).toBe(401);
  });

  it("accepts the token in the query for Server-Sent Events", async () => {
    const res = await app.request("/api/version?token=secret", { headers: host });
    expect(res.status).toBe(200);
  });

  it("refuses a foreign origin even with the token", async () => {
    const res = await app.request("/api/version", {
      headers: { ...host, authorization: "Bearer secret", origin: "https://evil.example" },
    });
    expect(res.status).toBe(403);
  });

  it("refuses a foreign host (DNS rebinding)", async () => {
    const res = await app.request("/api/version", {
      headers: { host: `evil.example:${port}`, authorization: "Bearer secret" },
    });
    expect(res.status).toBe(403);
  });

  it("answers the health check without the token", async () => {
    expect((await app.request("/healthz")).status).toBe(200);
  });
});

const authed = { ...host, authorization: "Bearer secret" };

describe("catalog API", () => {
  it("searches", async () => {
    const res = await app.request("/api/catalog?q=api&category=development&sort=popular", {
      headers: authed,
    });
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.entries.map((entry: { id: string }) => entry.id)).toEqual(["rohrpost", "postbote"]);
    expect(body.entries[0].icon).toBe("/catalog-files/icons/rohrpost.webp");
  });

  it("refuses an invalid query with a code", async () => {
    const res = await app.request("/api/catalog?category=nonsense", { headers: authed });
    expect(res.status).toBe(400);
    expect(await res.json()).toMatchObject({ code: "invalid_input" });
  });

  it("gives one app, the categories and the featured apps", async () => {
    expect((await app.request("/api/apps/kapitaen", { headers: authed })).status).toBe(200);
    expect((await app.request("/api/apps/nope", { headers: authed })).status).toBe(404);
    expect(await (await app.request("/api/categories", { headers: authed })).json()).toMatchObject({
      development: 2,
    });
    const featured = await (await app.request("/api/featured", { headers: authed })).json();
    expect(featured.appOfTheWeek.id).toBe("postbote");
    expect(featured.apps.map((entry: { id: string }) => entry.id)).toEqual(["postbote"]);
  });

  it("serves icons of a local catalog, and nothing outside its folder", async () => {
    writeFileSync(join(home, "icon.webp"), "x");
    expect((await app.request("/catalog-files/icon.webp", { headers: host })).status).toBe(200);
    expect((await app.request("/catalog-files/../../etc/passwd", { headers: host })).status).toBe(404);
    expect(
      (await app.request("/catalog-files/icon.webp", { headers: { host: "evil.example" } })).status,
    ).toBe(403);
  });
});

describe("interface files", () => {
  it("sends the Content-Security-Policy with HTML, not with other files", async () => {
    const files = async (path: string) =>
      path.endsWith(".js")
        ? new Response("x", { headers: { "content-type": "text/javascript" } })
        : new Response("<!doctype html>", { headers: { "content-type": "text/html;charset=utf-8" } });
    const withFiles = createApp({ token: "secret", port, ctx, files });
    const html = await withFiles.request("/apps/bruno", { headers: host });
    expect(html.headers.get("content-security-policy")).toContain("script-src 'self'");
    expect(html.headers.get("referrer-policy")).toBe("no-referrer");
    const script = await withFiles.request("/assets/app.js", { headers: host });
    expect(script.headers.get("content-security-policy")).toBeNull();
  });
});
