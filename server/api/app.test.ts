import { describe, expect, it } from "vitest";
import { createApp } from "./app.ts";

const port = 47000;
const app = createApp({ token: "secret", port });
const host = { host: `127.0.0.1:${port}` };

describe("API security", () => {
  it("answers with the token", async () => {
    const res = await app.request("/api/version", { headers: { ...host, authorization: "Bearer secret" } });
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({ name: "imageladen" });
  });

  it("refuses a request without the token", async () => {
    const res = await app.request("/api/version", { headers: host });
    expect(res.status).toBe(401);
    expect(await res.json()).toEqual({ code: "unauthorized" });
  });

  it("refuses a wrong token", async () => {
    const res = await app.request("/api/version", { headers: { ...host, authorization: "Bearer secreT" } });
    expect(res.status).toBe(401);
  });

  it("refuses a token of the right length with non-ASCII characters as unauthorized", async () => {
    const res = await app.request(`/api/version?token=${encodeURIComponent("secreä")}`, { headers: host });
    expect(res.status).toBe(401);
  });

  it("accepts the token in the query for Server-Sent Events", async () => {
    const res = await app.request("/api/version?token=secret", { headers: host });
    expect(res.status).toBe(200);
  });

  it("refuses a foreign origin even with the token", async () => {
    const res = await app.request("/api/version", {
      headers: { ...host, authorization: "Bearer secret", origin: "https://evil.example" },
    });
    expect(res.status).toBe(403);
  });

  it("refuses a foreign host (DNS rebinding)", async () => {
    const res = await app.request("/api/version", {
      headers: { host: `evil.example:${port}`, authorization: "Bearer secret" },
    });
    expect(res.status).toBe(403);
  });

  it("answers the health check without the token", async () => {
    expect((await app.request("/healthz")).status).toBe(200);
  });
});
