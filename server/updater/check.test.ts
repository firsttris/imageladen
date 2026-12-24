import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { createContext } from "../context.ts";
import { apiRelease } from "../github/testing.ts";
import { recordInstall } from "../registry/index.ts";
import { checkUpdates } from "./index.ts";

const APPS = Array.from({ length: 8 }, (_, index) => `app-${index}`);

/** Eight installed apps in v1 whose repositories have v2; `during` runs while GitHub is asked about one of them */
function setup(during: (repo: string, install: (id: string, version: string) => void) => void = () => {}) {
  const asking = { now: 0, most: 0 };
  const fetcher = async (url: string) => {
    const repo = /repos\/(o\/app-\d)\/releases/.exec(url)?.[1];
    if (!repo) return new Response("", { status: 404 });
    asking.now += 1;
    asking.most = Math.max(asking.most, asking.now);
    await Bun.sleep(5);
    asking.now -= 1;
    during(repo, install);
    return Response.json([apiRelease("v2"), apiRelease("v1")]);
  };
  const ctx = createContext({
    env: { HOME: mkdtempSync(join(tmpdir(), "imageladen-check-")), GITHUB_TOKEN: "t" },
    fetcher: fetcher as unknown as typeof fetch,
  });
  const install = (id: string, version: string) => {
    const file = {
      version,
      file: `/a/${version}`,
      asset: `${id}-x86_64.AppImage`,
      size: 1,
      digest: "sha256:0",
    };
    recordInstall(ctx.db, {
      id,
      name: id,
      repo: `o/${id}`,
      source: "github",
      desktopFile: "/d",
      iconFiles: [],
      version: file,
    });
  };
  for (const id of APPS) install(id, "v1");
  return { ctx, asking };
}

describe("checkUpdates", () => {
  it("asks for several apps at a time and answers in the order of the list", async () => {
    const { ctx, asking } = setup();
    const statuses = await checkUpdates(ctx);
    expect(statuses.map((status) => status.app)).toEqual(APPS);
    expect(statuses.every((status) => status.available && status.latest === "v2")).toBe(true);
    expect(asking.most).toBe(6);
  });

  it("leaves an app alone that was updated while GitHub was asked", async () => {
    const { ctx } = setup((repo, install) => repo === "o/app-3" && install("app-3", "v3"));
    const statuses = await checkUpdates(ctx);
    expect(statuses[3]).toMatchObject({ app: "app-3", current: "v3", available: false });
    expect(statuses.filter((status) => status.available)).toHaveLength(7);
  });
});
