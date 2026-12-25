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

  it("downloads with the ETag and answers nothing when the catalog is still the same", async () => {
    const online = (async (_url: string, init?: RequestInit) =>
      new Headers(init?.headers).get("if-none-match") === '"v1"'
        ? new Response(null, { status: 304 })
        : Response.json(sampleCatalog, { headers: { etag: '"v1"' } })) as unknown as typeof fetch;
    const url = "https://catalog.example/catalog.json";
    expect(await fetchCatalog(url, { fetcher: online })).toMatchObject({ base: url, etag: '"v1"' });
    expect(await fetchCatalog(url, { fetcher: online, etag: '"v1"' })).toBeUndefined();
  });

  it("fails without network, and for an answer that is no catalog", async () => {
    const answering = (answer: () => Response) => (async () => answer()) as unknown as typeof fetch;
    const failing = answering(() => {
      throw new Error("offline");
    });
    await expect(fetchCatalog("https://x.example/c.json", { fetcher: failing })).rejects.toThrow("offline");
    const odd = answering(() => Response.json({ entries: "none" }));
    await expect(fetchCatalog("https://x.example/c.json", { fetcher: odd })).rejects.toThrow();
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
