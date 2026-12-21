import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import type { CatalogEntry } from "../../shared/catalog.ts";
import { resolveAssets } from "../../shared/catalog.ts";
import { fetchCatalog, readCatalogFile } from "./source.ts";
import { sampleCatalog } from "./testing.ts";

const temp = () => mkdtempSync(join(tmpdir(), "imageladen-"));

describe("catalog source", () => {
  it("reads and validates a local file", () => {
    const dir = temp();
    writeFileSync(join(dir, "catalog.json"), JSON.stringify(sampleCatalog));
    const loaded = readCatalogFile(join(dir, "catalog.json"));
    expect(loaded.catalog.entries).toHaveLength(sampleCatalog.entries.length);
    expect(loaded.base).toBe(`file://${dir}/catalog.json`);
  });

  it("refuses an invalid file", () => {
    const dir = temp();
    writeFileSync(join(dir, "catalog.json"), JSON.stringify({ version: 1, entries: [{ id: 1 }] }));
    expect(() => readCatalogFile(join(dir, "catalog.json"))).toThrow();
  });

  it("downloads once, then asks with the ETag and uses the copy on 304 or without network", async () => {
    const dir = temp();
    const asked: (string | null)[] = [];
    const online = async (_url: string | URL | Request, init?: RequestInit) => {
      const etag = new Headers(init?.headers).get("if-none-match");
      asked.push(etag);
      return etag === '"v1"'
        ? new Response(null, { status: 304 })
        : new Response(JSON.stringify(sampleCatalog), { headers: { etag: '"v1"' } });
    };
    const url = "https://catalog.example/catalog.json";
    expect((await fetchCatalog(url, dir, online as typeof fetch)).catalog.entries.length).toBeGreaterThan(0);
    expect((await fetchCatalog(url, dir, online as typeof fetch)).catalog.generatedAt).toBe(
      sampleCatalog.generatedAt,
    );
    expect(asked).toEqual([null, '"v1"']);
    const offline = (async () => {
      throw new Error("offline");
    }) as unknown as typeof fetch;
    expect((await fetchCatalog(url, dir, offline)).base).toBe(url);
  });

  it("fails without network and without a copy", async () => {
    const offline = (async () => {
      throw new Error("offline");
    }) as unknown as typeof fetch;
    await expect(fetchCatalog("https://x.example/c.json", temp(), offline)).rejects.toThrow("offline");
  });
});

describe("resolveAssets", () => {
  const entry = { icon: "icons/a.webp", screenshot: "https://hub/s.png" } as CatalogEntry;

  it("makes relative paths absolute against a remote catalog", () => {
    expect(resolveAssets(entry, "https://cdn.example/c/catalog.json", "/catalog-files/")).toMatchObject({
      icon: "https://cdn.example/c/icons/a.webp",
      screenshot: "https://hub/s.png",
    });
  });

  it("serves them through the service for a local catalog", () => {
    expect(resolveAssets(entry, "file:///x/catalog.json", "/catalog-files/").icon).toBe(
      "/catalog-files/icons/a.webp",
    );
  });
});

describe("resolveAssets without a prefix", () => {
  it("gives file URLs for the command line", () => {
    expect(resolveAssets({ icon: "icons/a.webp" } as CatalogEntry, "file:///x/catalog.json").icon).toBe(
      "file:///x/icons/a.webp",
    );
  });
});
