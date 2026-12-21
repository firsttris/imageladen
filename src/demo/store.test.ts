import { describe, expect, it } from "vitest";
import { demo } from "./testing.ts";

describe("the demo's storage", () => {
  it("answers in the service's shape when the storage holds something else", async () => {
    const stored = JSON.stringify({
      installed: null,
      settings: { defaultMode: "manual", scanFolders: "not a list" },
    });
    const { call } = demo(["v1.0.0"], stored);
    expect(await call("GET", "/installed")).toEqual({ status: 200, body: [] });
    expect((await call("GET", "/settings")).body).toMatchObject({
      defaultMode: "manual",
      scanFolders: ["/home/demo/AppImages", "/home/demo/Downloads"],
      installFolder: "/home/demo/Applications",
    });
  });

  it("keeps the apps that still fit and drops the rest", async () => {
    const { call, install } = demo();
    await install();
    const [app] = (await call("GET", "/installed")).body as unknown as object[];
    const { call: again } = demo(["v1.0.0"], JSON.stringify({ installed: [app, { id: 1 }, "x"] }));
    expect(((await again("GET", "/installed")).body as unknown as object[]).length).toBe(1);
  });

  it("starts empty from storage that is not JSON", async () => {
    const { call } = demo(["v1.0.0"], "{not json");
    expect(await call("GET", "/installed")).toEqual({ status: 200, body: [] });
  });
});
