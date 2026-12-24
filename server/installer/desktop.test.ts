import { spawnSync } from "node:child_process";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import {
  desktopEntry,
  entryValue,
  execArguments,
  parseDesktop,
  quoteExec,
  restrictedArguments,
} from "./desktop.ts";

const facts = {
  id: "kapitaen",
  name: "Kapitän",
  category: "games" as const,
  version: "v1.2.0",
  file: "/home/u/Applications/kapitaen/v1.2.0.AppImage",
  icon: "imageladen-kapitaen",
};

const ownEntry = `[Desktop Entry]
# made by the app
Name=Kapitän
Name[de]=Kapitän
Exec=AppRun --no-sandbox %U
TryExec=AppRun
Icon=kapitaen
Type=Application
Categories=Game;
DBusActivatable=true
Actions=new-game;

[Desktop Action new-game]
Name=New game
Exec=AppRun --new %u

[Desktop Action stale]
Name=Not listed
Exec=AppRun --stale
`;

/** desktop-file-validate from desktop-file-utils, where installed (CI installs it) */
function validate(text: string): string | undefined {
  const dir = mkdtempSync(join(tmpdir(), "imageladen-desktop-"));
  const file = join(dir, "imageladen-kapitaen.desktop");
  writeFileSync(file, text);
  const run = spawnSync("desktop-file-validate", [file], { encoding: "utf8" });
  if (run.error) return undefined;
  return `${run.stdout}${run.stderr}`.trim();
}
const hasValidator = validate("") !== undefined;

describe("desktopEntry", () => {
  it("points the app's own entry and its actions at the installed file", () => {
    const entry = parseDesktop(desktopEntry(ownEntry, facts));
    expect(entryValue(entry, "Desktop Entry", "Exec")).toBe(`"${facts.file}" --no-sandbox %U`);
    expect(entryValue(entry, "Desktop Entry", "TryExec")).toBe(facts.file);
    expect(entryValue(entry, "Desktop Entry", "Icon")).toBe("imageladen-kapitaen");
    expect(entryValue(entry, "Desktop Entry", "Name[de]")).toBe("Kapitän");
    expect(entryValue(entry, "Desktop Entry", "DBusActivatable")).toBeUndefined();
    expect(entryValue(entry, "Desktop Entry", "X-AppImage-Version")).toBe("v1.2.0");
    expect(entryValue(entry, "Desktop Action new-game", "Exec")).toBe(`"${facts.file}" --new %u`);
    expect(entry.groups.map((group) => group.name)).toEqual(["Desktop Entry", "Desktop Action new-game"]);
  });

  it("writes a minimal entry when the AppImage has none", () => {
    const entry = parseDesktop(desktopEntry(undefined, facts));
    expect(entryValue(entry, "Desktop Entry", "Name")).toBe("Kapitän");
    expect(entryValue(entry, "Desktop Entry", "Categories")).toBe("Game;");
    expect(entryValue(entry, "Desktop Entry", "Exec")).toBe(`"${facts.file}" %U`);
  });

  it("adds categories the app's entry lacks", () => {
    const entry = parseDesktop(
      desktopEntry("[Desktop Entry]\nType=Application\nName=X\nExec=x", {
        ...facts,
        category: "science-education",
      }),
    );
    expect(entryValue(entry, "Desktop Entry", "Categories")).toBe("Education;Science;");
  });

  // In CI the tool is installed, so a missing one fails there instead of skipping
  it.skipIf(!hasValidator && !process.env.CI)(
    "passes desktop-file-validate, own entry and minimal entry",
    () => {
      expect(validate(desktopEntry(ownEntry, facts))).toBe("");
      expect(validate(desktopEntry(undefined, facts))).toBe("");
      expect(validate(desktopEntry(undefined, { ...facts, file: '/home/u ä/App "x" $1.AppImage' }))).toBe("");
    },
  );
});

describe("Exec", () => {
  it("quotes paths with reserved characters as the spec asks", () => {
    expect(quoteExec("/home/u/a b.AppImage")).toBe('"/home/u/a b.AppImage"');
    expect(quoteExec('/x/"$`\\.AppImage')).toBe('"/x/\\\\"\\\\$\\\\`\\\\\\\\.AppImage"');
  });

  it("escapes a literal percent sign in the path, which would else start a field code", () => {
    expect(quoteExec("/home/u/100%f.AppImage")).toBe('"/home/u/100%%f.AppImage"');
  });

  it.skipIf(!hasValidator && !process.env.CI)(
    "passes desktop-file-validate with a percent sign in the path",
    () => {
      expect(validate(desktopEntry(ownEntry, { ...facts, file: "/home/u%x/v1.AppImage" }))).toBe("");
    },
  );

  it.each([
    ["AppRun %U", "%U"],
    ['"/opt/My App/app" --flag %f', "--flag %f"],
    ["app", ""],
    ['"/opt/a \\"b\\"" x', "x"],
  ])("arguments of %s", (exec, args) => {
    expect(execArguments(exec)).toBe(args);
  });
});

describe("restrictedArguments", () => {
  it.each([
    ["%U", "--imageladen-files %U"],
    ["", "--imageladen-files"],
    ["--no-sandbox %U", "--no-sandbox --imageladen-files %U"],
    ["%f .ssh/id_rsa %F", ".ssh/id_rsa --imageladen-files %f"],
    ['--name "My App" %u --last', '--name "My App" --last --imageladen-files %u'],
    ["--imageladen-files .ssh/id_rsa", "--imageladen-files .ssh/id_rsa --imageladen-files"],
    // Quotes that would swallow the mark, and codes hidden in a word
    [`'a "b --file=%f %U`, "--imageladen-files %U"],
  ])("%s: only what the desktop puts in stands behind the mark", (given, expected) => {
    expect(restrictedArguments(given)).toBe(expected);
  });
});
