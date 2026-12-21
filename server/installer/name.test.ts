import { describe, expect, it } from "vitest";
import { chooseName, embeddedName, titleOf } from "./name.ts";

describe("titleOf", () => {
  it("keeps roman numerals upper case and joining words lower case", () => {
    expect(titleOf(["god", "of", "war", "iii", "remastered"])).toBe("God of War III Remastered");
    expect(titleOf(["the", "lord", "of", "the", "rings", "ii"])).toBe("The Lord of the Rings II");
    expect(titleOf(["final", "fantasy", "xiv"])).toBe("Final Fantasy XIV");
    expect(titleOf(["age", "of", "empires", "iv"])).toBe("Age of Empires IV");
  });

  it("capitalises other words, also ones that only look like numerals", () => {
    expect(titleOf(["esde"])).toBe("Esde");
    expect(titleOf(["mix", "civil", "vim"])).toBe("Mix Civil Vim");
    expect(titleOf(["of", "mice"])).toBe("Of Mice");
  });
});

describe("embeddedName", () => {
  it("reads Name= of the main group, not a localized one or an action's", () => {
    const desktop = [
      "[Desktop Entry]",
      "Name[de]=Gott des Krieges",
      "Name=God of War III Remastered",
      "Actions=new;",
      "",
      "[Desktop Action new]",
      "Name=New window",
    ].join("\n");
    expect(embeddedName(desktop)).toBe("God of War III Remastered");
    expect(embeddedName("[Desktop Entry]\nName=ES-DE\n")).toBe("ES-DE");
  });

  it("is undefined without an entry or a name", () => {
    expect(embeddedName(undefined)).toBeUndefined();
    expect(embeddedName("[Desktop Entry]\nName=\n")).toBeUndefined();
    expect(embeddedName("[Desktop Action x]\nName=X\n")).toBeUndefined();
  });
});

describe("chooseName", () => {
  it("keeps a recorded name, else prefers the entry's over the fallback", () => {
    expect(chooseName("SpartanPort", "Spartan Port", "x")).toBe("SpartanPort");
    expect(chooseName(undefined, "ES-DE", "Esde")).toBe("ES-DE");
    expect(chooseName(undefined, undefined, "SpartanPort")).toBe("SpartanPort");
  });
});
