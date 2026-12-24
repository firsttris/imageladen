import { existsSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { type InstalledApp, oldVersions } from "../../shared/installed.ts";
import { setup } from "../cli/testing.ts";

const installed = async (computer: ReturnType<typeof setup>): Promise<InstalledApp> => {
  await computer.run("list", "--json");
  return computer.json()[0];
};

describe("laden clean", () => {
  it("deletes the previous version, names it first with --dry-run, and frees its space", async () => {
    const computer = setup();
    await computer.run("install", "kapitaen", "--version", "v1.1.0");
    await computer.run("update", "kapitaen");
    const before = await installed(computer);
    const [old] = oldVersions(before);
    expect(old?.version).toBe("v1.1.0");

    expect(await computer.run("clean", "--dry-run", "--json")).toBe(0);
    expect(computer.json()).toEqual({ dryRun: true, removed: [old?.file], freed: old?.size });
    expect(existsSync(old?.file ?? "")).toBe(true);

    expect(await computer.run("clean", "kapitaen", "--json")).toBe(0);
    expect(computer.json()).toEqual({ removed: [old?.file], freed: old?.size });
    expect(existsSync(old?.file ?? "")).toBe(false);
    const after = await installed(computer);
    expect(after.versions.map((version) => version.version)).toEqual(["v1.2.0"]);
    expect(existsSync(after.versions[0]?.file ?? "")).toBe(true);

    expect(await computer.run("clean", "nope")).toBe(3);
  });

  it("keeps the active and the pinned version, and every one that cannot be downloaded again", async () => {
    const computer = setup();
    await computer.run("install", "kapitaen", "--version", "v1.1.0");
    const app = await installed(computer);
    const [version] = app.versions;
    if (!version) throw new Error("nothing installed");
    const versions = [version, { ...version, version: "v1" }, { ...version, version: "v2", pinned: true }];
    expect(oldVersions({ ...app, versions }).map((item) => item.version)).toEqual(["v1"]);
    expect(oldVersions({ ...app, repo: "", versions })).toEqual([]);
  });
});
