import { existsSync, mkdirSync, mkdtempSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it, vi } from "vitest";
import { createContext } from "./context.ts";
import { askRunning } from "./running.ts";
import { serve } from "./serve.ts";

const newContext = () =>
  createContext({
    env: { HOME: mkdtempSync(join(tmpdir(), "imageladen-home-")), IMAGELADEN_CATALOG: "/none" },
  });

const start = (ctx = newContext()) => {
  const url = serve({
    port: 0,
    token: "secret",
    withStartCode: true,
    exitWhenIdle: false,
    files: async () => undefined,
    ctx,
  });
  return { ctx, url, note: join(ctx.paths.data, "service.json") };
};

const redeem = async (url: URL) => {
  const res = await fetch(new URL("/api/start", url), {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ code: url.searchParams.get("code") }),
  });
  return res.json();
};

describe("a second start", () => {
  it("gets a window of the running service, with a code of its own", async () => {
    const { ctx, url, note } = start();
    // The token in it opens the whole API, so only the user may read it
    expect(statSync(note).mode & 0o777).toBe(0o600);
    const second = await askRunning(ctx);
    expect(second?.port).toBe(url.port);
    expect(second?.href).not.toContain("secret");
    expect(second?.searchParams.get("code")).not.toBe(url.searchParams.get("code"));
    expect(await redeem(second as URL)).toEqual({ token: "secret" });
    expect(await redeem(url)).toEqual({ token: "secret" });
  });

  it("starts a service when none runs, when it is another version and when it does not answer", async () => {
    expect(await askRunning(newContext())).toBeUndefined();
    const { ctx, note } = start();
    const running = JSON.parse(readFileSync(note, "utf8"));
    const noted = (change: object) => writeFileSync(note, JSON.stringify({ ...running, ...change }));
    noted({ version: "0.0.1" });
    expect(await askRunning(ctx)).toBeUndefined();
    noted({ port: 1 });
    expect(await askRunning(ctx)).toBeUndefined();
    noted({ token: "of an earlier start" });
    expect(await askRunning(ctx)).toBeUndefined();
    writeFileSync(note, "{");
    expect(await askRunning(ctx)).toBeUndefined();
  });

  it("does not send the token through a proxy", async () => {
    const { ctx } = start();
    const through: string[] = [];
    const proxy = Bun.serve({ port: 0, fetch: (req) => new Response(String(through.push(req.url))) });
    vi.stubEnv("http_proxy", `http://127.0.0.1:${proxy.port}`);
    vi.stubEnv("no_proxy", "");
    vi.stubEnv("NO_PROXY", "");
    try {
      expect(await askRunning(ctx)).toBeDefined();
      expect(through).toEqual([]);
    } finally {
      vi.unstubAllEnvs();
      proxy.stop(true);
    }
  });

  it("does not stop a service that cannot note where it runs", async () => {
    const ctx = newContext();
    // In place of the file, as a full disk cannot be had here
    mkdirSync(join(ctx.paths.data, "service.json.new"), { recursive: true });
    const { url, note } = start(ctx);
    expect((await fetch(new URL("/healthz", url))).status).toBe(200);
    expect(existsSync(note)).toBe(false);
  });

  it("is not answered without the token", async () => {
    const { url } = start();
    const res = await fetch(new URL("/api/open", url), {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: "{}",
    });
    expect(res.status).toBe(401);
  });
});
