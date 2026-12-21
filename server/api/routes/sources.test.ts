import { existsSync, mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { sampleCatalog } from "../../catalog/testing.ts";
import { appImage, ownBuild, RELEASES, release } from "../../cli/testing.ts";
import { createContext } from "../../context.ts";
import { apiRelease, fakeFetcher } from "../../github/testing.ts";
import { createApp } from "../app.ts";

const LOGBUCH = "https://api.github.com/repos/matrose/logbuch";

function setup(offered: (home: string) => string[] = () => []) {
  const home = mkdtempSync(join(tmpdir(), "imageladen-home-"));
  writeFileSync(join(home, "catalog.json"), JSON.stringify(sampleCatalog));
  const asset = (name: string) => ({
    name,
    size: 100 * 1024 * 1024,
    browser_download_url: `https://x/${name}`,
    digest: null,
  });
  const { fetcher } = fakeFetcher({
    [LOGBUCH]: {
      body: JSON.stringify({
        full_name: "matrose/logbuch",
        description: "Notes at sea",
        stargazers_count: 1240,
        default_branch: "main",
      }),
    },
    [`${LOGBUCH}/releases?per_page=20`]: {
      body: JSON.stringify([
        apiRelease("v0.9.2", {
          assets: [
            asset("Logbuch-0.9.2-x86_64.AppImage"),
            asset("Logbuch-0.9.2-aarch64.AppImage"),
            asset("Logbuch-0.9.2.tar.gz"),
          ],
        }),
      ]),
    },
    "https://raw.githubusercontent.com/matrose/logbuch/main/README.md": { body: "# Logbuch\n\nNotes." },
    [RELEASES]: { body: JSON.stringify([release("v1.2.0")]) },
  });
  const ctx = createContext({
    env: { HOME: home, IMAGELADEN_CATALOG: join(home, "catalog.json") },
    fetcher: fetcher as typeof fetch,
  });
  mkdirSync(join(home, "Software"), { recursive: true });
  const app = createApp({ token: "t", port: 47004, ctx, offered: offered(home) });
  const headers = { host: "127.0.0.1:47004", authorization: "Bearer t", "content-type": "application/json" };
  const post = (path: string, body: unknown) =>
    app.request(path, { method: "POST", headers, body: JSON.stringify(body) });
  const get = (path: string) => app.request(path, { headers });
  return { post, get, home };
}

describe("sources API", () => {
  it("previews a repository outside the catalog like the mockup", async () => {
    const { post } = setup();
    const res = await post("/api/sources/github/preview", { url: "https://github.com/matrose/logbuch" });
    expect(res.status).toBe(200);
    const preview = await res.json();
    expect(preview).toMatchObject({
      repo: "matrose/logbuch",
      name: "logbuch",
      description: "Notes at sea",
      stars: 1240,
      catalogId: null,
      installedId: null,
      release: { tag: "v0.9.2" },
      hasReadme: true,
    });
    expect(preview.assets.map((asset: { name: string }) => asset.name)).toEqual([
      "Logbuch-0.9.2-x86_64.AppImage",
      "Logbuch-0.9.2-aarch64.AppImage",
    ]);
    if (process.arch === "x64") expect(preview.suggested).toBe("Logbuch-0.9.2-x86_64.AppImage");
  });

  it("names the catalog app of a repository in the catalog, and refuses what is no repository", async () => {
    const { post } = setup();
    const known = await post("/api/sources/github/preview", { url: "seefahrt/kapitaen" });
    expect(await known.json()).toMatchObject({ catalogId: "kapitaen" });
    expect((await post("/api/sources/github/preview", { url: "https://example.org/x" })).status).toBe(400);
    expect((await post("/api/sources/github/preview", { url: "matrose/nope" })).status).toBe(404);
  });

  it("scans the downloads and adopts only a file the scan lists", async () => {
    const { post, get, home } = setup();
    mkdirSync(join(home, "Downloads"));
    const file = join(home, "Downloads", "Kapitaen-1.1.0-x86_64.AppImage");
    writeFileSync(file, ownBuild, { mode: 0o755 });
    expect(await (await get("/api/scan")).json()).toMatchObject([{ path: file, app: { id: "kapitaen" } }]);
    const outside = await post("/api/scan/adopt", { path: join(home, "elsewhere.AppImage") });
    expect(outside.status).toBe(404);
    expect(await outside.json()).toMatchObject({ code: "not_scanned" });
    const adopted = await post("/api/scan/adopt", { path: file });
    expect(adopted.status).toBe(200);
    expect(await adopted.json()).toMatchObject({ id: "kapitaen", activeVersion: "1.1.0" });
    expect(existsSync(file)).toBe(false);
    expect(await (await get("/api/scan")).json()).toEqual([]);
  });

  it("offers an AppImage opened with Imageladen for adopting, wherever it lies, and nothing else", async () => {
    const opened = (home: string) => join(home, "Software", "Logbuch-0.9.2-x86_64.AppImage");
    const { get, post, home } = setup((home) => [opened(home)]);
    mkdirSync(join(home, "Software"), { recursive: true });
    writeFileSync(opened(home), appImage, { mode: 0o755 });
    writeFileSync(join(home, "Software", "Other-1.0-x86_64.AppImage"), appImage, { mode: 0o755 });
    const listed = (await (await get("/api/scan")).json()) as { path: string }[];
    expect(listed.map((item) => item.path)).toEqual([opened(home)]);
    const refused = await post("/api/scan/adopt", {
      path: join(home, "Software", "Other-1.0-x86_64.AppImage"),
    });
    expect(refused.status).toBe(404);
    expect((await post("/api/scan/adopt", { path: opened(home) })).status).toBe(200);
    expect(existsSync(opened(home))).toBe(false);
    expect(await (await get("/api/scan")).json()).toEqual([]);
  });

  it("does not offer a folder opened with Imageladen for adopting", async () => {
    const { get } = setup((home) => [join(home, "Software")]);
    const listed = await get("/api/scan");
    expect(listed.status).toBe(200);
    expect(await listed.json()).toEqual([]);
  });
});
