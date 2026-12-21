import { describe, expect, it } from "vitest";
import { changeDefaults, defaultsFor } from "./mimeapps.ts";

const TYPES = ["application/vnd.appimage", "application/x-iso9660-appimage"];
const first = (entries: string[]) => [
  "imageladen-imageladen.desktop",
  ...entries.filter((e) => !e.startsWith("imageladen-")),
];
const without = (entries: string[]) => entries.filter((e) => !e.startsWith("imageladen-"));

const KDE = `[Added Associations]
application/vnd.appimage=org.kde.ark.desktop;

[Default Applications]
text/plain=org.kde.kate.desktop;
application/vnd.appimage=it.mijorus.gearlever.desktop;

[Removed Associations]
image/png=gimp.desktop;
`;

describe("mimeapps.list", () => {
  it("reads the defaults of a type from its group only, in order", () => {
    expect(defaultsFor(KDE, "application/vnd.appimage")).toEqual(["it.mijorus.gearlever.desktop"]);
    expect(defaultsFor(KDE, "image/png")).toEqual([]);
    expect(defaultsFor("", "text/plain")).toEqual([]);
    expect(defaultsFor("[Default Applications]\na/b = x.desktop ; y.desktop\n", "a/b")).toEqual([
      "x.desktop",
      "y.desktop",
    ]);
  });

  it("puts Imageladen first and keeps the app before behind it, the other groups untouched", () => {
    const changed = changeDefaults(KDE, TYPES, first);
    expect(defaultsFor(changed, "application/vnd.appimage")).toEqual([
      "imageladen-imageladen.desktop",
      "it.mijorus.gearlever.desktop",
    ]);
    expect(defaultsFor(changed, "application/x-iso9660-appimage")).toEqual(["imageladen-imageladen.desktop"]);
    expect(changed).toContain("[Added Associations]\napplication/vnd.appimage=org.kde.ark.desktop;\n");
    expect(changed).toContain("text/plain=org.kde.kate.desktop;");
    expect(changed).toContain("\n\n[Removed Associations]\nimage/png=gimp.desktop;\n");
  });

  it("gives the types back as they were when Imageladen is taken out again", () => {
    expect(changeDefaults(changeDefaults(KDE, TYPES, first), TYPES, without)).toBe(KDE);
  });

  it("adds the group to an empty or a file without it", () => {
    expect(changeDefaults("", TYPES, first)).toBe(
      "[Default Applications]\napplication/vnd.appimage=imageladen-imageladen.desktop;\napplication/x-iso9660-appimage=imageladen-imageladen.desktop;\n",
    );
    expect(changeDefaults("[Added Associations]\na/b=c.desktop;\n", ["a/b"], first)).toBe(
      "[Added Associations]\na/b=c.desktop;\n\n[Default Applications]\na/b=imageladen-imageladen.desktop;\n",
    );
  });

  it("drops a type's line once its list is empty", () => {
    const only = "[Default Applications]\napplication/vnd.appimage=imageladen-imageladen.desktop;\n";
    expect(changeDefaults(only, TYPES, without)).toBe("[Default Applications]\n");
  });
});
