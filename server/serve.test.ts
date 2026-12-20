import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, it } from "vitest";
import { createContext } from "./context.ts";
import { serve } from "./serve.ts";

it("accepts requests on the port the system chose for port 0", async () => {
  const ctx = createContext({ env: { HOME: mkdtempSync(join(tmpdir(), "imageladen-home-")) } });
  const url = serve({ port: 0, token: "t", exitWhenIdle: false, files: async () => undefined, ctx });
  const res = await fetch(new URL("/api/version", url), { headers: { authorization: "Bearer t" } });
  expect(res.status).toBe(200);
});
