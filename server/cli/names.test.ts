import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { apiRelease } from "../github/testing.ts";
import { fakeAppImage, sha256Of } from "../installer/testing.ts";
import { binary, setup } from "./testing.ts";

/*
 * Names and versions as the user's machine showed them (2026-12-21): God of War III Remastered adopted from Gear
 * Lever, and FelipePrado0/SpartanPort, whose tags carry a prefix (`windows-v3.3.0`).
 */

const REPO = "FelipePrado0/SpartanPort";
const RELEASES = `https://api.github.com/repos/${REPO}/releases?per_page=20`;
const url = (tag: string, name: string) => `https://github.com/${REPO}/releases/download/${tag}/${name}`;

const withEntry = fakeAppImage({
  files: {
    "gow3.desktop": "[Desktop Entry]\nType=Application\nName=God of War III Remastered\nExec=AppRun\n",
  },
});
const withoutEntry = fakeAppImage({ files: {} });

const release = (tag: string, image: Uint8Array, name = "spartanport-x86_64.AppImage") =>
  apiRelease(tag, {
    assets: [{ name, size: image.length, browser_download_url: url(tag, name), digest: sha256Of(image) }],
  });

function spartanPort(tags: string[], image = withoutEntry) {
  const routes = Object.fromEntries(
    tags.map((tag) => [url(tag, "spartanport-x86_64.AppImage"), binary(image)]),
  );
  const context = setup({
    [RELEASES]: { body: JSON.stringify(tags.map((tag) => release(tag, image))) },
    ...routes,
  });
  return context;
}

function downloads(home: string, name: string, data: Uint8Array) {
  mkdirSync(join(home, "Downloads"), { recursive: true });
  writeFileSync(join(home, "Downloads", name), data, { mode: 0o755 });
  return join(home, "Downloads", name);
}

describe("the name of an app", () => {
  it("is the one the AppImage's own entry gives", async () => {
    const { run, json, home } = setup();
    expect(
      await run("adopt", downloads(home, "god_of_war_iii_remastered.appimage", withEntry), "--json"),
    ).toBe(0);
    expect(json()).toMatchObject({ id: "god-of-war-iii-remastered", name: "God of War III Remastered" });
  });

  it("is made from the file name last, with roman numerals and joining words as written in titles", async () => {
    const { run, json, home } = setup();
    expect(
      await run("adopt", downloads(home, "god_of_war_iii_remastered.appimage", withoutEntry), "--json"),
    ).toBe(0);
    expect(json()).toMatchObject({ name: "God of War III Remastered", activeVersion: "unknown" });
  });

  it("is the repository's name as written on GitHub when the AppImage names none", async () => {
    const { run, json } = spartanPort(["windows-v3.3.0"]);
    expect(await run("install", REPO, "--json")).toBe(0);
    expect(json()).toMatchObject({ id: "spartanport", name: "SpartanPort" });
  });

  it("stays the recorded one when a later version's entry names another", async () => {
    const { run, json, routes } = spartanPort(["windows-v3.3.0"]);
    expect(await run("install", REPO, "--json")).toBe(0);
    routes[RELEASES] = {
      body: JSON.stringify([release("windows-v3.4.0", withEntry), release("windows-v3.3.0", withoutEntry)]),
    };
    routes[url("windows-v3.4.0", "spartanport-x86_64.AppImage")] = binary(withEntry);
    expect(await run("update", "spartanport", "--json")).toBe(0);
    expect(json()).toMatchObject({ app: { name: "SpartanPort" } });
  });
});

describe("a tag with a prefix", () => {
  it("names the file by its version and stays the version's identity for updates", async () => {
    const { run, json, home, routes } = spartanPort(["windows-v3.3.0"]);
    expect(await run("install", REPO, "--json")).toBe(0);
    const folder = join(home, "Applications", "spartanport");
    expect(json()).toMatchObject({
      activeVersion: "windows-v3.3.0",
      versions: [{ version: "windows-v3.3.0", file: join(folder, "v3.3.0.AppImage") }],
    });
    routes[RELEASES] = {
      body: JSON.stringify([
        release("windows-v3.4.0", withoutEntry),
        release("windows-v3.2.1-issue1422-test1", withoutEntry),
        release("windows-v3.3.0", withoutEntry),
      ]),
    };
    routes[url("windows-v3.4.0", "spartanport-x86_64.AppImage")] = binary(withoutEntry);
    expect(await run("update", "--check", "--json")).toBe(0);
    expect(json()).toMatchObject([{ app: "spartanport", latest: "windows-v3.4.0", available: true }]);
    expect(await run("update", "spartanport", "--json")).toBe(0);
    expect(json()).toMatchObject({ from: "windows-v3.3.0", to: "windows-v3.4.0" });
    expect(existsSync(join(folder, "v3.4.0.AppImage"))).toBe(true);
    expect(await run("version", "spartanport", "windows-v3.3.0", "--json")).toBe(0);
    expect(json()).toMatchObject({ app: { activeVersion: "windows-v3.3.0" } });
  });

  it("names the file by the whole tag when another tag of the same version holds the short name", async () => {
    const { run, home, routes } = spartanPort(["windows-v3.3.0"]);
    expect(await run("install", REPO, "--json")).toBe(0);
    routes[RELEASES] = {
      body: JSON.stringify([release("linux-v3.3.0", withoutEntry), release("windows-v3.3.0", withoutEntry)]),
    };
    routes[url("linux-v3.3.0", "spartanport-x86_64.AppImage")] = binary(withoutEntry);
    expect(await run("install", REPO, "--version", "linux-v3.3.0", "--json")).toBe(0);
    const folder = join(home, "Applications", "spartanport");
    expect(existsSync(join(folder, "v3.3.0.AppImage"))).toBe(true);
    expect(existsSync(join(folder, "linux-v3.3.0.AppImage"))).toBe(true);
  });

  it("gives a tag without a prefix its own file when a prefixed tag of the same version holds that name", async () => {
    const { run, json, home, routes } = spartanPort(["linux-v3.3.0"]);
    expect(await run("install", REPO, "--json")).toBe(0);
    routes[RELEASES] = {
      body: JSON.stringify([release("v3.3.0", withEntry), release("linux-v3.3.0", withoutEntry)]),
    };
    routes[url("v3.3.0", "spartanport-x86_64.AppImage")] = binary(withEntry);
    expect(await run("install", REPO, "--version", "v3.3.0", "--json")).toBe(0);
    const files: string[] = json().versions.map((item: { file: string }) => item.file);
    expect(new Set(files).size).toBe(2);
    const folder = join(home, "Applications", "spartanport");
    expect(existsSync(join(folder, "v3.3.0.AppImage"))).toBe(true);
    expect(files.every((file) => existsSync(file))).toBe(true);
  });

  it("without a recognisable version keeps the whole tag as file name", async () => {
    const { run, json, home } = spartanPort(["build-731-0d1788a"]);
    expect(await run("install", REPO, "--json")).toBe(0);
    expect(json().versions[0].file).toBe(
      join(home, "Applications", "spartanport", "build-731-0d1788a.AppImage"),
    );
  });
});
