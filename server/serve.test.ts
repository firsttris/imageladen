import { expect, it } from "vitest";
import { serve } from "./serve.ts";

it("accepts requests on the port the system chose for port 0", async () => {
  const url = serve({ port: 0, token: "t", exitWhenIdle: false, files: async () => undefined });
  const res = await fetch(new URL("/api/version", url), { headers: { authorization: "Bearer t" } });
  expect(res.status).toBe(200);
});
