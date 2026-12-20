import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { readmeSchema, releasesResultSchema } from "../../shared/github.ts";
import { sampleCatalog } from "../catalog/testing.ts";
import { createContext } from "../context.ts";
import { apiRelease, fakeFetcher, type Route } from "../github/testing.ts";
import { runCli } from "./index.ts";

const RAW = "https://raw.githubusercontent.com";
const releasesOf = (repo: string) => `https://api.github.com/repos/${repo}/releases?per_page=20`;

const setup = (routes: Record<string, Route> = {}) => {
  const home = mkdtempSync(join(tmpdir(), "imageladen-home-"));
  const catalog = join(home, "catalog.json");
  writeFileSync(catalog, JSON.stringify(sampleCatalog));
  const { fetcher } = fakeFetcher(routes);
  const out: string[] = [];
  const err: string[] = [];
  const run = (...argv: string[]) =>
    runCli(argv, {
      io: { out: (text) => out.push(text), err: (text) => err.push(text) },
      context: () =>
        createContext({ env: { HOME: home, IMAGELADEN_CATALOG: catalog }, fetcher: fetcher as typeof fetch }),
    });
  return { run, out, err };
};

describe("laden info", () => {
  it("shows the catalog entry by id or repository", async () => {
    const { run, out } = setup();
    expect(await run("info", "seefahrt/kapitaen", "--json")).toBe(0);
    expect(JSON.parse(out[0] ?? "")).toMatchObject({ id: "kapitaen", category: "games" });
    expect(await run("info", "kapitaen")).toBe(0);
    expect(out[1]).toContain("repository: https://github.com/seefahrt/kapitaen");
  });

  it("ends with exit code 3 for an unknown app", async () => {
    const { run, out } = setup();
    expect(await run("info", "nope", "--json")).toBe(3);
    expect(JSON.parse(out[0] ?? "")).toMatchObject({ error: { code: "not_found" } });
  });

  it("ends with exit code 2 without an app", async () => {
    expect(await setup().run("info")).toBe(2);
  });
});

describe("laden readme", () => {
  it("prints the README as text, and as the API's document with --json", async () => {
    const { run, out } = setup({
      [`${RAW}/seefahrt/kapitaen/main/README.md`]: { body: "# Kapitän\n\nA <b>sea</b> battle" },
    });
    expect(await run("readme", "kapitaen")).toBe(0);
    expect(out[0]).toBe("Kapitän\n\nA sea battle");
    expect(await run("readme", "kapitaen", "--json")).toBe(0);
    expect(readmeSchema.parse(JSON.parse(out[1] ?? "")).html).toContain("<b>sea</b>");
  });

  it("reads a repository outside the catalog from its default branch", async () => {
    const { run, out } = setup({ [`${RAW}/someone/tool/HEAD/README.md`]: { body: "Tool" } });
    expect(await run("readme", "someone/tool")).toBe(0);
    expect(out[0]).toBe("Tool");
  });
});

describe("laden releases", () => {
  it("lists releases with their files", async () => {
    const { run, out } = setup({
      [releasesOf("seefahrt/kapitaen")]: { body: JSON.stringify([apiRelease("v1.2.0")]) },
    });
    expect(await run("releases", "kapitaen")).toBe(0);
    expect(out[0]).toContain("v1.2.0  2026-12-01\n  bruno_1.2.0_x86_64_linux.AppImage (117.7 MB)");
    expect(await run("releases", "kapitaen", "--json")).toBe(0);
    expect(releasesResultSchema.parse(JSON.parse(out[1] ?? "")).releases).toHaveLength(1);
  });

  it("ends with exit code 5 and the reset when the rate limit is used up", async () => {
    const { run, out } = setup({
      [releasesOf("seefahrt/kapitaen")]: { status: 429, headers: { "x-ratelimit-reset": "1798000000" } },
    });
    expect(await run("releases", "kapitaen", "--json")).toBe(5);
    expect(JSON.parse(out[0] ?? "")).toMatchObject({
      error: { code: "rate_limited", reset: expect.any(String) },
    });
  });
});
