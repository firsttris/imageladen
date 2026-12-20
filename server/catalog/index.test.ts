import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it, vi } from "vitest";
import { openDatabase } from "../db/client.ts";
import { ensureCatalog, featured, searchCatalog } from "./index.ts";
import { sampleCatalog } from "./testing.ts";

const folder = () => {
  const dir = mkdtempSync(join(tmpdir(), "imageladen-"));
  writeFileSync(join(dir, "catalog.json"), JSON.stringify(sampleCatalog));
  writeFileSync(
    join(dir, "featured.json"),
    JSON.stringify({ collections: [{ id: "c", title: { en: "C" }, text: { en: "" }, apps: ["postbote"] }] }),
  );
  return dir;
};

describe("ensureCatalog", () => {
  it("loads the configured catalog and its featured.json", async () => {
    const dir = folder();
    const db = openDatabase(":memory:");
    const source = await ensureCatalog({ db, cacheDir: dir, location: join(dir, "catalog.json") });
    expect(source).toBe(`file://${dir}/catalog.json`);
    expect(searchCatalog(db, {}).total).toBe(6);
    expect(featured(db).collections[0]?.apps).toEqual(["postbote"]);
  });

  it("falls back to the snapshot when nothing is configured", async () => {
    const dir = folder();
    const db = openDatabase(":memory:");
    await ensureCatalog({ db, cacheDir: dir, snapshot: join(dir, "catalog.json") });
    expect(searchCatalog(db, {}).total).toBe(6);
  });

  it("falls back to the snapshot when the configured catalog is unreachable", async () => {
    const dir = folder();
    const db = openDatabase(":memory:");
    const offline = (async () => {
      throw new Error("offline");
    }) as unknown as typeof fetch;
    await ensureCatalog({
      db,
      cacheDir: dir,
      location: "https://catalog.example/catalog.json",
      snapshot: join(dir, "catalog.json"),
      fetcher: offline,
    });
    expect(searchCatalog(db, {}).total).toBe(6);
  });

  it("fails when there is no catalog at all", async () => {
    const offline = (async () => {
      throw new Error("offline");
    }) as unknown as typeof fetch;
    const db = openDatabase(":memory:");
    await expect(
      ensureCatalog({ db, cacheDir: folder(), location: "https://catalog.example/c.json", fetcher: offline }),
    ).rejects.toThrow("offline");
  });

  it("remembers the new source when the configured catalog has the same generatedAt as the snapshot", async () => {
    const dir = folder();
    const db = openDatabase(":memory:");
    const snapshot = join(dir, "catalog.json");
    await ensureCatalog({ db, cacheDir: dir, snapshot });
    const url = "https://catalog.example/catalog.json";
    const online = (async () => new Response(JSON.stringify(sampleCatalog))) as unknown as typeof fetch;
    const ctx = { db, cacheDir: dir, location: url, snapshot, fetcher: online };
    expect(await ensureCatalog(ctx)).toBe(url);
    // the next request is not due for a check and reads the source from the database
    expect(await ensureCatalog(ctx)).toBe(url);
  });

  it("does not download the unreachable default catalog again on every request", async () => {
    const dir = folder();
    const db = openDatabase(":memory:");
    let calls = 0;
    const unreachable = (async () => {
      calls += 1;
      return new Response("Not Found", { status: 404 });
    }) as unknown as typeof fetch;
    const ctx = { db, cacheDir: dir, snapshot: join(dir, "catalog.json"), fetcher: unreachable };
    await ensureCatalog(ctx);
    await ensureCatalog(ctx);
    await ensureCatalog(ctx);
    expect(searchCatalog(db, {}).total).toBe(6);
    expect(calls).toBe(1);
  });

  it("gives up on a download that does not answer and falls back to the snapshot", async () => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    try {
      const dir = folder();
      const db = openDatabase(":memory:");
      const silent = ((_url: string, init?: RequestInit) =>
        new Promise((_resolve, reject) =>
          init?.signal?.addEventListener("abort", () => reject(init.signal?.reason)),
        )) as unknown as typeof fetch;
      const pending = ensureCatalog({
        db,
        cacheDir: dir,
        snapshot: join(dir, "catalog.json"),
        fetcher: silent,
      });
      let settled = false;
      pending.then(() => {
        settled = true;
      });
      await vi.advanceTimersByTimeAsync(60_000);
      expect(settled).toBe(true);
      expect(searchCatalog(db, {}).total).toBe(6);
    } finally {
      vi.useRealTimers();
    }
  });
});
