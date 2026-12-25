import { Database } from "bun:sqlite";
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import type { InstalledApp } from "../../shared/installed.ts";
import { appImage, ownBuild, setup } from "./testing.ts";

/** The database refuses the record: what a full disk does at the worst moment */
const refuseRecords = (home: string) => {
  const db = new Database(join(home, ".local/share/imageladen/imageladen.db"));
  db.run(
    "CREATE TRIGGER refuse BEFORE INSERT ON installed_versions BEGIN SELECT RAISE(ABORT, 'refused'); END",
  );
  db.close();
};

describe("what fails halfway", () => {
  it("an update leaves the version from before, with its entry and its icon", async () => {
    const { run, json, home } = setup();
    await run("install", "kapitaen", "--version", "v1.1.0");
    await run("list", "--json");
    const [before] = json() as InstalledApp[];
    const files = [before?.desktopFile ?? "", ...(before?.iconFiles ?? [])];
    const contents = () => files.map((file) => readFileSync(file).toString("base64"));
    const old = contents();
    refuseRecords(home);
    await expect(run("update", "kapitaen")).rejects.toThrow();
    expect(contents()).toEqual(old);
    expect(readdirSync(join(home, "Applications/kapitaen"))).toEqual(["v1.1.0.AppImage"]);
  });

  it("a file whose install was killed before its record is used, not downloaded a second time", async () => {
    const { run, json, home } = setup();
    await run("install", "kapitaen", "--json");
    const [version] = (json() as InstalledApp).versions;
    const data = readFileSync(version?.file ?? "");
    await run("remove", "kapitaen", "--yes");
    mkdirSync(join(home, "Applications/kapitaen"), { recursive: true });
    writeFileSync(version?.file ?? "", data);
    expect(await run("install", "kapitaen", "--json")).toBe(0);
    expect((json() as InstalledApp).versions[0]?.file).toBe(version?.file);
    expect(readdirSync(join(home, "Applications/kapitaen"))).toHaveLength(1);
  });

  it("an adopted file is back where the user had it", async () => {
    const { run, home } = setup();
    await run("list");
    mkdirSync(join(home, "Downloads"));
    const file = join(home, "Downloads", "Other-1.0.AppImage");
    writeFileSync(file, ownBuild);
    refuseRecords(home);
    await expect(run("adopt", file)).rejects.toThrow();
    expect(readFileSync(file).length).toBe(ownBuild.length);
    expect(existsSync(join(home, ".local/share/applications/imageladen-other.desktop"))).toBe(false);
  });

  it("a recognised app keeps its id, its entry and its data when it cannot become the catalog app", async () => {
    const { run, json, home } = setup();
    mkdirSync(join(home, "Downloads"));
    const file = join(home, "Downloads", "game.AppImage");
    writeFileSync(file, appImage);
    expect(await run("adopt", file, "--id", "game", "--version", "0.1", "--json")).toBe(0);
    const data = join(home, ".local/share/imageladen/sandbox/game");
    mkdirSync(data, { recursive: true });
    const db = new Database(join(home, ".local/share/imageladen/imageladen.db"));
    db.run("CREATE TRIGGER refuse BEFORE INSERT ON installed_apps BEGIN SELECT RAISE(ABORT, 'refused'); END");
    db.close();
    await expect(run("install", "kapitaen")).rejects.toThrow();
    const entries = readdirSync(join(home, ".local/share/applications"));
    expect(entries.filter((name) => name.endsWith(".desktop"))).toEqual(["imageladen-game.desktop"]);
    expect(entries.filter((name) => name.endsWith(".old"))).toEqual([]);
    expect(existsSync(data)).toBe(true);
    await run("list", "--json");
    expect(json()).toMatchObject([{ id: "game", activeVersion: "0.1", repo: "" }]);
  });

  it("adopting never replaces a file the user has at the place it goes to", async () => {
    const { run, json, home } = setup();
    mkdirSync(join(home, "Downloads"));
    mkdirSync(join(home, "Applications/other"), { recursive: true });
    const theirs = join(home, "Applications/other/1.0.AppImage");
    writeFileSync(theirs, "something of the user's");
    const file = join(home, "Downloads", "Other-1.0.AppImage");
    writeFileSync(file, ownBuild);
    expect(await run("adopt", file, "--json")).toBe(0);
    expect(readFileSync(theirs, "utf8")).toBe("something of the user's");
    expect((json() as InstalledApp).versions[0]?.file).toBe(join(home, "Applications/other/1.0_2.AppImage"));
  });
});
