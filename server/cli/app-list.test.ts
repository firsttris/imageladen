import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import type { AppList } from "../../shared/app-list.ts";
import { RELEASES, setup } from "./testing.ts";

/** The list of one computer, read on another: `kapitaen` pinned to v1.1.0 there, with the mode "notify" */
async function exported() {
  const one = setup();
  await one.run("install", "kapitaen", "--version", "v1.1.0");
  await one.run("version", "kapitaen", "v1.1.0", "--pin");
  await one.run("mode", "kapitaen", "notify");
  const file = join(one.home, "apps.json");
  expect(await one.run("export", file)).toBe(0);
  return { file, list: JSON.parse(readFileSync(file, "utf8")) as AppList };
}

const appsOf = async (computer: ReturnType<typeof setup>) => {
  await computer.run("list", "--json");
  return computer.json();
};

describe("laden export and import", () => {
  it("installs the same apps on another computer, with their mode and pin", async () => {
    const { file, list } = await exported();
    expect(list.apps).toEqual([
      {
        id: "kapitaen",
        name: "Kapitän",
        repo: "seefahrt/kapitaen",
        mode: "notify",
        pinned: "v1.1.0",
        variant: "kapitaen-{version}-x86_64.appimage",
      },
    ]);
    const other = setup();
    expect(await other.run("import", file, "--dry-run", "--json")).toBe(0);
    expect(other.json()).toEqual({ apps: [{ app: "kapitaen", status: "planned", version: "v1.1.0" }] });
    expect(await appsOf(other)).toEqual([]);

    expect(await other.run("import", file, "--json")).toBe(0);
    expect(other.json()).toEqual({ apps: [{ app: "kapitaen", status: "installed", version: "v1.1.0" }] });
    const [app] = await appsOf(other);
    expect(app).toMatchObject({ activeVersion: "v1.1.0", mode: "notify" });
    expect(app.versions[0].pinned).toBe(true);

    // What is there is left alone
    expect(await other.run("import", file, "--json")).toBe(0);
    expect(other.json().apps[0].status).toBe("present");
  });

  it("goes on after an app that fails and ends with its exit code", async () => {
    const { file, list } = await exported();
    const gone = { id: "gone", name: "Gone", repo: "someone/gone", mode: "auto" as const };
    writeFileSync(file, JSON.stringify({ ...list, apps: [gone, ...list.apps] }));
    const other = setup();
    expect(await other.run("import", file, "--json")).toBe(3);
    expect(other.json().error.apps).toEqual([
      { app: "gone", status: "failed", error: { code: "not_found" } },
      { app: "kapitaen", status: "installed", version: "v1.1.0" },
    ]);
  });

  it("does not install an app twice that was adopted under another id", async () => {
    const { file } = await exported();
    const other = setup();
    const download = join(other.home, "Kapitaen-v1.1.0-x86_64.AppImage");
    writeFileSync(download, "#!/bin/sh\n", { mode: 0o755 });
    other.routes[RELEASES] = { body: "[]" };
    await other.run(
      "adopt",
      download,
      "--repo",
      "seefahrt/kapitaen",
      "--id",
      "captain",
      "--version",
      "v1.1.0",
    );
    const [adopted] = await appsOf(other);
    expect(adopted?.id).toBe("captain");
    await other.run("import", file, "--json");
    expect(other.json().apps[0].status).toBe("present");
  });

  it("refuses a file that is no list, and names what cannot be listed", async () => {
    const one = setup();
    const file = join(one.home, "x.json");
    writeFileSync(file, `{"imageladen":1,"apps":[{"id":"x","name":"X","repo":"../x","mode":"auto"}]}`);
    expect(await one.run("import", file)).toBe(2);
    expect(await one.run("import", join(one.home, "none.json"))).toBe(2);
    expect(await one.run("import")).toBe(2);
    expect(await one.run("export")).toBe(0);
    expect(one.json()).toEqual({ imageladen: 1, apps: [] });
  });
});
