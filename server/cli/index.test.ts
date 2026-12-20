import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { searchResultSchema } from "../../shared/catalog.ts";
import { sampleCatalog } from "../catalog/testing.ts";
import { createContext } from "../context.ts";
import { runCli } from "./index.ts";

const setup = () => {
  const home = mkdtempSync(join(tmpdir(), "imageladen-home-"));
  const catalog = join(home, "catalog.json");
  writeFileSync(catalog, JSON.stringify(sampleCatalog));
  const out: string[] = [];
  const err: string[] = [];
  const run = (...argv: string[]) =>
    runCli(argv, {
      io: { out: (text) => out.push(text), err: (text) => err.push(text) },
      context: () => createContext({ env: { HOME: home, IMAGELADEN_CATALOG: catalog } }),
    });
  return { run, out, err, home };
};

describe("laden search", () => {
  it("prints one JSON document with --json", async () => {
    const { run, out } = setup();
    expect(await run("search", "api", "--json")).toBe(0);
    expect(out).toHaveLength(1);
    const result = searchResultSchema.parse(JSON.parse(out[0] ?? ""));
    expect(result.entries.map((entry) => entry.id)).toEqual(expect.arrayContaining(["postbote", "rohrpost"]));
    expect(result.entries[0]?.icon).toMatch(/^file:\/\/.*\/icons\/.*\.webp$/);
  });

  it("prints text without --json", async () => {
    const { run, out } = setup();
    expect(await run("search", "notes")).toBe(0);
    expect(out[0]).toContain("notizkiste");
    expect(out[0]).toContain("1 of 1 match(es)");
  });

  it("filters by category and limits", async () => {
    const { run, out } = setup();
    await run("search", "api", "--category", "development", "--sort", "popular", "--limit", "1", "--json");
    expect(JSON.parse(out[0] ?? "")).toMatchObject({ total: 2, entries: [{ id: "rohrpost" }] });
  });

  it("ends with exit code 2 and an error code on wrong usage", async () => {
    const { run, out } = setup();
    expect(await run("search", "api", "--category", "nonsense", "--json")).toBe(2);
    expect(JSON.parse(out[0] ?? "")).toMatchObject({ error: { code: "invalid_input" } });
    expect(await run("search", "--json")).toBe(2);
    expect(await run("frobnicate")).toBe(2);
    expect(await run("search", "--unknown-flag")).toBe(2);
  });

  it("has help with examples", async () => {
    const { run, out } = setup();
    expect(await run("search", "--help")).toBe(0);
    expect(out[0]).toContain("examples:");
  });

  it("reports a missing catalog as a network error", async () => {
    const home = mkdtempSync(join(tmpdir(), "imageladen-home-"));
    const out: string[] = [];
    const code = await runCli(["search", "x", "--json"], {
      io: { out: (text) => out.push(text), err: () => {} },
      context: () => createContext({ env: { HOME: home, IMAGELADEN_CATALOG: join(home, "missing.json") } }),
    });
    expect(code).toBe(5);
    expect(JSON.parse(out[0] ?? "")).toMatchObject({ error: { code: "catalog_unavailable" } });
  });
});

describe("laden with an unknown command", () => {
  it("treats names of Object.prototype as unknown commands", async () => {
    const { run, out } = setup();
    for (const command of ["constructor", "toString", "hasOwnProperty"]) {
      expect(await run(command, "--json")).toBe(2);
      expect(JSON.parse(out.at(-1) ?? "null")).toMatchObject({ error: { code: "invalid_input" } });
    }
  });
});
