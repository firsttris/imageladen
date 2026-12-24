import { spawnSync } from "node:child_process";
import { chmodSync, existsSync, mkdirSync, mkdtempSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { FILES_FOLLOW } from "../desktop.ts";
import { launcherScript, shellWord } from "./launcher.ts";

/** Runs the script with a `bwrap` that only writes down its arguments, one per line */
function start(...args: string[]) {
  const root = mkdtempSync(join(tmpdir(), "imageladen-sandbox-"));
  const [bin, home, run] = ["bin", "home", "run"].map((name) => join(root, name)) as [string, string, string];
  for (const folder of [bin, join(home, "Downloads"), join(home, "My Docs"), run])
    mkdirSync(folder, { recursive: true });
  writeFileSync(join(bin, "bwrap"), '#!/bin/sh\nprintf "%s\\n" "$@"\n');
  chmodSync(join(bin, "bwrap"), 0o755);
  writeFileSync(join(home, "My Docs", "letter.txt"), "");
  symlinkSync(join(home, "My Docs", "letter.txt"), join(home, "Downloads", "link.txt"));
  symlinkSync(join(home, "My Docs"), join(home, "Downloads", "folder"));
  const own = join(root, "it's own");
  const script = join(root, "start");
  writeFileSync(
    script,
    launcherScript({ name: "Bru\nno", file: join(home, "Applications", "bruno.AppImage"), home: own }),
  );
  const env = { PATH: `${bin}:/usr/bin:/bin`, HOME: home, XDG_RUNTIME_DIR: run };
  const given = args.map((arg) => arg.replace("HOME", home));
  const result = spawnSync("bash", [script, ...given], { encoding: "utf8", env, cwd: home });
  return { ...result, home, own, given, lines: result.stdout.split("\n") };
}

const bound = (lines: string[], option: string) =>
  lines.flatMap((line, index) => (line === option ? [lines.slice(index + 1, index + 3)] : []));

describe("launcherScript", () => {
  it("gives the app a home folder of its own, the downloads and its own file, nothing else of the user's", () => {
    const { status, stderr, lines, home, own } = start();
    expect([status, stderr]).toEqual([0, ""]);
    const writable = [...bound(lines, "--bind"), ...bound(lines, "--bind-try")];
    expect(writable).toEqual([
      [join(own, "tmp"), "/tmp"],
      [join(own, "home"), home],
      [join(home, "Downloads"), join(home, "Downloads")],
    ]);
    expect(bound(lines, "--ro-bind")).toContainEqual([
      join(home, "Applications", "bruno.AppImage"),
      "/app.AppImage",
    ]);
    expect(bound(lines, "--unsetenv")[0]?.[0]).toBe("DBUS_SESSION_BUS_ADDRESS");
    expect(existsSync(join(own, "home"))).toBe(true);
  });

  it("hands over the files it is opened with, as paths and as file:// addresses", () => {
    const { lines, home, given } = start(
      "--flag",
      FILES_FOLLOW,
      "file://HOME/My%20Docs/letter.txt",
      "HOME/nope",
    );
    const letter = join(home, "My Docs", "letter.txt");
    expect(bound(lines, "--bind")).toContainEqual([letter, letter]);
    expect(lines.slice(lines.indexOf("--") + 1).filter(Boolean)).toEqual([
      "/app.AppImage",
      ...given.filter((arg) => arg !== FILES_FOLLOW),
    ]);
  });

  it("does not hand over files the app names itself, nor through links it made in the downloads", () => {
    const letter = "HOME/My Docs/letter.txt";
    for (const args of [
      [letter],
      [letter, FILES_FOLLOW],
      [FILES_FOLLOW, letter, FILES_FOLLOW],
      [FILES_FOLLOW, "My Docs/letter.txt"],
      [FILES_FOLLOW, "HOME/Downloads/link.txt"],
      [FILES_FOLLOW, "HOME/Downloads/folder/letter.txt"],
    ]) {
      const { lines, status } = start(...args);
      expect(status).toBe(0);
      expect(bound(lines, "--bind").map(([, target]) => target)).toHaveLength(2);
    }
  });

  it("quotes a word for the shell", () => {
    const word = `a'b $(id) "c"`;
    expect(spawnSync("sh", ["-c", `printf %s ${shellWord(word)}`], { encoding: "utf8" }).stdout).toBe(word);
  });
});
