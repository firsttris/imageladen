import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { appImage, setup } from "./testing.ts";

/* The setting `installFolder` with the scan: every AppImage is listed once, whichever folders overlap */

describe("laden scan with an install folder that overlaps the scanned folders", () => {
  it.each([
    ["a scan folder", "AppImages"],
    ["a folder inside ~/Applications", "Applications/Software"],
  ])("lists a file once when the install folder is %s", async (_, folder) => {
    const { run, json, home } = setup();
    const path = join(home, folder);
    mkdirSync(path, { recursive: true });
    writeFileSync(join(path, "Tool-1.0.AppImage"), appImage, { mode: 0o755 });
    expect(await run("settings", "set", "install-folder", path)).toBe(0);
    expect(await run("scan", "--json")).toBe(0);
    expect(json().map((item: { path: string }) => item.path)).toEqual([join(path, "Tool-1.0.AppImage")]);
  });
});

describe("laden install and adopt into an install folder that cannot be created", () => {
  it("fail with the code folder_unavailable instead of throwing", async () => {
    const { run, json, home } = setup();
    writeFileSync(join(home, "taken"), "a file");
    expect(await run("settings", "set", "install-folder", join(home, "taken"))).toBe(0);
    expect(await run("install", "kapitaen", "--json")).toBe(1);
    expect(json().error).toMatchObject({
      code: "folder_unavailable",
      folder: join(home, "taken", "kapitaen"),
    });
    mkdirSync(join(home, "Downloads"), { recursive: true });
    const file = join(home, "Downloads", "Kapitaen-v1.1.0-x86_64.AppImage");
    writeFileSync(file, appImage, { mode: 0o755 });
    expect(await run("adopt", file, "--json")).toBe(1);
    expect(json().error).toMatchObject({ code: "folder_unavailable" });
  });
});
