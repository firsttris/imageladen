import { existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import type { InstalledApp } from "../../shared/installed.ts";
import { FILES_FOLLOW } from "../installer/desktop.ts";
import { fakeRunner, setup } from "./testing.ts";

const entryOf = (home: string) =>
  readFileSync(join(home, ".local/share/applications/imageladen-kapitaen.desktop"), "utf8");

describe("laden sandbox", () => {
  it("starts the app through the script, in every version, until it is let out again", async () => {
    const { run, json, home } = setup();
    const folder = join(home, ".local/share/imageladen/sandbox/kapitaen");
    await run("install", "kapitaen", "--version", "v1.1.0");
    expect(await run("sandbox", "kapitaen", "on", "--json")).toBe(0);
    expect((json() as InstalledApp).sandbox).toBe(true);
    expect(entryOf(home)).toContain(`Exec="${folder}/start" ${FILES_FOLLOW} %U`);
    expect(readFileSync(join(folder, "start"), "utf8")).toContain("v1.1.0.AppImage'");

    expect(await run("update", "kapitaen")).toBe(0);
    expect(entryOf(home)).toContain(`Exec="${folder}/start" ${FILES_FOLLOW} %U`);
    expect(readFileSync(join(folder, "start"), "utf8")).toContain("v1.2.0.AppImage'");

    expect(await run("sandbox", "kapitaen", "off")).toBe(0);
    expect(entryOf(home)).toContain("v1.2.0.AppImage");
    expect(entryOf(home)).not.toContain("sandbox");
    expect(existsSync(join(folder, "start"))).toBe(false);
  });

  it("repairs an entry that does not fit the record", async () => {
    const { run, home } = setup();
    await run("install", "kapitaen");
    const free = entryOf(home);
    await run("sandbox", "kapitaen", "on");
    const restricted = entryOf(home);
    const file = join(home, ".local/share/applications/imageladen-kapitaen.desktop");
    writeFileSync(file, free);
    expect(await run("sandbox", "kapitaen", "on")).toBe(0);
    expect(entryOf(home)).toBe(restricted);
  });

  it("keeps the app's own folder when it is removed, but not the script", async () => {
    const { run, home } = setup();
    const folder = join(home, ".local/share/imageladen/sandbox/kapitaen");
    await run("install", "kapitaen");
    await run("sandbox", "kapitaen", "on");
    writeFileSync(join(folder, "data"), "");
    expect(await run("remove", "kapitaen")).toBe(0);
    expect(readdirSync(folder)).toEqual(["data"]);
  });

  it("changes nothing without bubblewrap, for an unknown app, or with wrong words", async () => {
    const runner = fakeRunner((command) => ({ ok: command !== "bwrap", missing: true, output: "" }));
    const { run, json, home } = setup({}, runner);
    await run("install", "kapitaen");
    const before = entryOf(home);
    expect(await run("sandbox", "kapitaen", "on")).toBe(1);
    expect(entryOf(home)).toBe(before);
    await run("list", "--json");
    expect((json() as InstalledApp[])[0]?.sandbox).toBe(false);
    expect(await run("sandbox", "nope", "on")).toBe(3);
    expect(await run("sandbox", "kapitaen", "maybe")).toBe(2);
  });
});
