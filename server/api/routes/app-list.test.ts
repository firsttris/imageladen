import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import type { AppListExport } from "../../../shared/app-list.ts";
import type { InstalledApp } from "../../../shared/installed.ts";
import { sampleCatalog } from "../../catalog/testing.ts";
import { appImage, binary, DOWNLOAD, RELEASES, release } from "../../cli/testing.ts";
import { createContext } from "../../context.ts";
import { fakeFetcher } from "../../github/testing.ts";
import { createApp } from "../app.ts";

function setup() {
  const home = mkdtempSync(join(tmpdir(), "imageladen-home-"));
  writeFileSync(join(home, "catalog.json"), JSON.stringify(sampleCatalog));
  const { fetcher } = fakeFetcher({
    [RELEASES]: { body: JSON.stringify([release("v1.2.0")]) },
    [`${DOWNLOAD}/v1.2.0/k.AppImage`]: binary(appImage),
  });
  const ctx = createContext({
    env: { HOME: home, IMAGELADEN_CATALOG: join(home, "catalog.json") },
    fetcher: fetcher as typeof fetch,
  });
  const app = createApp({ token: "t", port: 47004, ctx });
  const headers = { host: "127.0.0.1:47004", authorization: "Bearer t", "content-type": "application/json" };
  const get = async <T>(path: string) => (await (await app.request(path, { headers })).json()) as T;
  const load = (body: unknown) =>
    app.request("/api/app-list", { method: "POST", headers, body: JSON.stringify(body) });
  return { get, load };
}

const listed = { id: "kapitaen", name: "Kapitän", repo: "seefahrt/kapitaen", mode: "manual" };

describe("the list of apps", () => {
  it("starts installing what is missing and says what failed and what was there", async () => {
    const { get, load } = setup();
    const gone = { id: "gone", name: "Gone", repo: "someone/gone", mode: "auto" };
    const answer = await load({ imageladen: 1, apps: [gone, listed] });
    expect(answer.status).toBe(202);
    expect(await answer.json()).toEqual({
      started: [{ id: "kapitaen", name: "Kapitän" }],
      present: [],
      failed: [{ name: "Gone", error: { code: "not_found" } }],
    });
    await expect.poll(async () => (await get<InstalledApp[]>("/api/installed"))[0]?.mode).toBe("manual");
    expect(await (await load({ imageladen: 1, apps: [listed] })).json()).toMatchObject({
      started: [],
      present: ["Kapitän"],
    });
    expect((await get<AppListExport>("/api/app-list")).list.apps).toMatchObject([listed]);
  });

  it("refuses what is no list", async () => {
    expect((await setup().load({ apps: [] })).status).toBe(400);
  });
});
