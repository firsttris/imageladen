import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { fakeRunner } from "../../cli/testing.ts";
import { createContext } from "../../context.ts";
import { fakeFetcher } from "../../github/testing.ts";
import type { RunResult } from "../../system.ts";
import { createApp } from "../app.ts";

function setup(answer?: (command: string, args: string[]) => RunResult, status = 200) {
  const home = mkdtempSync(join(tmpdir(), "imageladen-home-"));
  const runner = fakeRunner(answer);
  const { fetcher } = fakeFetcher({ "https://api.github.com/rate_limit": { status } });
  const ctx = createContext({ env: { HOME: home }, run: runner.run, fetcher: fetcher as typeof fetch });
  const app = createApp({ token: "t", port: 47004, ctx });
  const headers = { host: "127.0.0.1:47004", authorization: "Bearer t", "content-type": "application/json" };
  const put = (body: unknown) =>
    app.request("/api/settings", { method: "PUT", headers, body: JSON.stringify(body) });
  const get = () => app.request("/api/settings", { headers });
  return { put, get, home, commands: runner.commands };
}

describe("settings API", () => {
  it("stores a change and shows the token only as set", async () => {
    const { put, get } = setup();
    const changed = await put({ githubToken: "ghp_secret", defaultMode: "notify" });
    expect(changed.status).toBe(200);
    const text = await (await get()).text();
    expect(text).not.toContain("ghp_secret");
    expect(JSON.parse(text)).toMatchObject({
      githubToken: { set: true, fromEnvironment: false },
      defaultMode: "notify",
    });
  });

  it("does not store a token GitHub refuses", async () => {
    const { put, get } = setup(undefined, 401);
    const answer = await put({ githubToken: "expired" });
    expect(answer.status).toBe(409);
    expect(await answer.json()).toEqual({ code: "token_refused" });
    expect(await (await get()).json()).toMatchObject({ githubToken: { set: false, refused: false } });
  });

  it("refuses what does not fit, and says when systemctl refuses the timer", async () => {
    expect((await setup().put({ defaultMode: "often" })).status).toBe(400);
    expect((await setup().put({ scanFolders: "/tmp" })).status).toBe(400);
    const refused = setup((_, args) => ({
      ok: args[1] !== "enable",
      missing: false,
      output: "no bus",
    }));
    const answer = await refused.put({ dailyCheck: true, notifications: false });
    expect(answer.status).toBe(409);
    expect(await answer.json()).toEqual({ code: "timer_failed", params: { output: "no bus" } });
    expect(await (await refused.get()).json()).toMatchObject({ notifications: false, dailyCheck: false });
  });

  it("refuses scan folders that are not absolute paths", async () => {
    // The scan reads them relative to the service's working folder, so "~/Software" would find nothing, silently
    expect((await setup().put({ scanFolders: ["~/Software"] })).status).toBe(400);
    expect((await setup().put({ scanFolders: ["relative/path"] })).status).toBe(400);
  });
});
