import { Database } from "bun:sqlite";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it, vi } from "vitest";
import { migrate, openDatabase } from "../db/client.ts";
import { migrations } from "../db/migrations.gen.ts";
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

  it("takes the collections from the snapshot, and keeps them when only featured.json fails to arrive", async () => {
    const db = openDatabase(":memory:");
    const dir = mkdtempSync(join(tmpdir(), "imageladen-catalog-"));
    const snapshot = join(dir, "snapshot.json");
    const collections = [{ id: "write", title: { en: "Write" }, text: { en: "" }, apps: ["notizkiste"] }];
    writeFileSync(snapshot, JSON.stringify({ ...sampleCatalog, featured: { collections } }));
    const location = "https://example.org/catalog.json";
    const failing = (async () => {
      throw new Error("offline");
    }) as unknown as typeof fetch;
    await ensureCatalog({ db, cacheDir: dir, location, snapshot, fetcher: failing });
    expect(featured(db).collections).toEqual(collections);
    const half = (async (input: string | URL) =>
      String(input).endsWith("featured.json")
        ? new Response("", { status: 503 })
        : Response.json(sampleCatalog)) as unknown as typeof fetch;
    const later = () => new Date(Date.now() + 24 * 60 * 60 * 1000);
    await ensureCatalog({ db, cacheDir: dir, location, snapshot, fetcher: half, now: later });
    expect(featured(db).collections).toEqual(collections);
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

describe("ensureCatalog after an update", () => {
  it("loads the catalog again after the update that stores the creation dates, even when it has not changed", async () => {
    const dir = folder();
    const path = join(dir, "imageladen.db");
    const location = join(dir, "catalog.json");
    const now = () => new Date("2026-12-21T12:00:00Z");
    // A database of the version before: the same catalog loaded and just checked, without the dates (its schema
    // did not know them, so its data has none either)
    const sqlite = new Database(path, { create: true });
    migrate(
      sqlite,
      migrations.filter((migration) => migration.tag < "0006"),
    );
    for (const { created: _, ...entry } of sampleCatalog.entries)
      sqlite.run(
        "INSERT INTO catalog_entries (id, name, summary, repo, category, stars, last_release, data) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
        [
          entry.id,
          entry.name,
          entry.summary,
          entry.repo,
          entry.category,
          entry.stars,
          entry.lastRelease,
          JSON.stringify(entry),
        ],
      );
    const meta: [string, string][] = [
      ["generatedAt", sampleCatalog.generatedAt],
      ["source", `file://${location}`],
      ["location", location],
      ["checkedAt", String(now().getTime())],
    ];
    for (const [key, value] of meta)
      sqlite.run("INSERT INTO catalog_meta (key, value) VALUES (?, ?)", [key, value]);
    sqlite.close();
    const db = openDatabase(path);
    await ensureCatalog({ db, cacheDir: dir, location, now });
    expect(searchCatalog(db, { sort: "new" }).entries[0]?.id).toBe("kapitaen");
  });
});
