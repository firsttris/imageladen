import { describe, expect, it } from "vitest";
import { apiRelease } from "../../server/github/testing.ts";
import { demo, postboteAsset } from "./testing.ts";

/** Where the demo has to answer as the service does (server/updater): the update check, pins and file variants */
describe("updates in the demo", () => {
  it("does not offer an older stable release as an update to an active prerelease", async () => {
    const { call, install } = demo([apiRelease("v3.0.0-beta", { prerelease: true }), "v2.0.0"]);
    await install({ version: "v3.0.0-beta" });
    expect((await call("POST", "/updates/check", {})).body).toEqual([
      { app: "postbote", current: "v3.0.0-beta", latest: null, available: false, pinned: false },
    ]);
  });

  it("keeps the file variant installed before when a release has several", async () => {
    const files = (tag: string) => [
      postboteAsset(`postbote-${tag}-x86_64.AppImage`, tag),
      postboteAsset(`postbote-wayland-${tag}-x86_64.AppImage`, tag),
    ];
    const { call, done, install, installed } = demo([
      apiRelease("v2.0.0", { assets: files("2.0.0") }),
      apiRelease("v1.0.0", { assets: files("1.0.0") }),
    ]);
    await install({ version: "v1.0.0", asset: "postbote-wayland-1.0.0-x86_64.AppImage" });
    const updated = done("postbote");
    expect((await call("POST", "/installed/postbote/update", {})).status).toBe(202);
    await updated;
    expect((await installed())[0]?.versions[0]?.asset).toBe("postbote-wayland-2.0.0-x86_64.AppImage");
  });

  it("refuses to update a pinned app, as the service does", async () => {
    const { call, install } = demo(["v2.0.0", "v1.0.0"]);
    await install({ version: "v1.0.0" });
    await call("POST", "/installed/postbote/version", { version: "v1.0.0", pin: true });
    expect(await call("POST", "/installed/postbote/update", {})).toEqual({
      status: 409,
      body: { code: "pinned", params: { app: "postbote", version: "v1.0.0" } },
    });
  });
});
