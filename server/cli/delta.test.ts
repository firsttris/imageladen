import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import type { InstalledApp } from "../../shared/installed.ts";
import { sha256Of } from "../installer/testing.ts";
import { appImage, binary, DOWNLOAD, RELEASES, release, setup } from "./testing.ts";

describe("an update when the release has a .zsync file", () => {
  it("falls back to the whole file when the control file is of no use", async () => {
    // The fake `.zsync` of v1.2.0 is not there (404)
    const computer = setup();
    await computer.run("install", "kapitaen", "--version", "v1.1.0");
    expect(await computer.run("update", "kapitaen", "--json")).toBe(0);
    const urls = computer.calls.map((call) => call.url);
    expect(urls).toContain(`${DOWNLOAD}/v1.2.0/z`);
    expect(urls).toContain(`${DOWNLOAD}/v1.2.0/k.AppImage`);
    await computer.run("list", "--json");
    const [app] = computer.json() as InstalledApp[];
    const active = app?.versions.find((version) => version.version === "v1.2.0");
    expect(active?.digest).toBe(sha256Of(appImage));
    expect(readFileSync(active?.file ?? "").length).toBe(appImage.length);
  });

  it("deletes what a killed update left when the app is removed", async () => {
    const computer = setup();
    await computer.run("install", "kapitaen");
    const folder = join(computer.home, "Applications", "kapitaen");
    const left = join(folder, ".kapitaen.delta");
    writeFileSync(left, "");
    await computer.run("remove", "kapitaen");
    expect(existsSync(folder)).toBe(false);
  });

  it("does not ask for it on a first install or without a digest to check the result", async () => {
    const computer = setup();
    const [asset, ...others] = release("v1.2.0").assets;
    const plain = release("v1.2.0", { assets: [{ ...asset, digest: null }, ...others] });
    computer.routes[RELEASES] = { body: JSON.stringify([plain, release("v1.1.0")]) };
    computer.routes[`${DOWNLOAD}/v1.2.0/k.AppImage`] = binary(appImage);
    await computer.run("install", "kapitaen", "--version", "v1.1.0");
    await computer.run("update", "kapitaen");
    expect(computer.calls.filter((call) => call.url.endsWith("/z"))).toEqual([]);
  });
});
