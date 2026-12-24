import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it, vi } from "vitest";
import { createContext } from "./context.ts";
import { serve } from "./serve.ts";

it("accepts requests on the port the system chose for port 0", async () => {
  const ctx = createContext({ env: { HOME: mkdtempSync(join(tmpdir(), "imageladen-home-")) } });
  const url = serve({ port: 0, token: "t", exitWhenIdle: false, files: async () => undefined, ctx });
  const res = await fetch(new URL("/api/version", url), { headers: { authorization: "Bearer t" } });
  expect(res.status).toBe(200);
});

describe("the start code", () => {
  const start = () =>
    serve({
      port: 0,
      token: "secret",
      withStartCode: true,
      exitWhenIdle: false,
      files: async () => undefined,
      ctx: createContext({ env: { HOME: mkdtempSync(join(tmpdir(), "imageladen-home-")) } }),
    });
  const redeem = (url: URL, code: string | null, headers = {}) =>
    fetch(new URL("/api/start", url), {
      method: "POST",
      headers: { "content-type": "application/json", ...headers },
      body: JSON.stringify({ code }),
    });

  it("stands in the start URL in place of the token and gives it once", async () => {
    const url = start();
    expect(url.href).not.toContain("secret");
    const code = url.searchParams.get("code");
    const first = await redeem(url, code);
    expect(await first.json()).toEqual({ token: "secret" });
    expect((await redeem(url, code)).status).toBe(401);
  });

  it("is refused when wrong or handed in by another page, and still works afterwards", async () => {
    const url = start();
    const code = url.searchParams.get("code");
    expect((await redeem(url, "wrong")).status).toBe(401);
    expect((await redeem(url, code, { origin: "https://evil.example" })).status).toBe(403);
    expect((await redeem(url, code)).status).toBe(200);
  });
});

describe("ending when idle", () => {
  const start = () => {
    const exit = vi.fn();
    const ctx = createContext({ env: { HOME: mkdtempSync(join(tmpdir(), "imageladen-home-")) } });
    const idle = { timeoutMs: 200, exit };
    const url = serve({ port: 0, token: "t", exitWhenIdle: true, files: async () => undefined, ctx, idle });
    return { exit, url };
  };

  it("waits for an open event stream and ends once it is closed", async () => {
    const { exit, url } = start();
    const window = new AbortController();
    // Kept until the end: a response nobody holds is collected, and its connection closed with it
    const res = await fetch(new URL("/api/events?token=t", url), { signal: window.signal });
    // On a busy computer the first request may come after the short timeout; only what follows counts
    exit.mockClear();
    await Bun.sleep(600);
    expect(exit).not.toHaveBeenCalled();
    expect(res.bodyUsed).toBe(false);
    window.abort();
    await vi.waitFor(() => expect(exit).toHaveBeenCalled(), 3000);
  });

  it("sends a sign of life on a quiet event stream, so the connection stays open", async () => {
    const { url } = start();
    const window = new AbortController();
    const res = await fetch(new URL("/api/events?token=t", url), { signal: window.signal });
    const reader = res.body?.getReader();
    const read = async () => new TextDecoder().decode((await reader?.read())?.value);
    expect(await read()).toBe(": alive\n\n");
    expect(await read()).toBe(": alive\n\n");
    window.abort();
  }, 9000);
});
