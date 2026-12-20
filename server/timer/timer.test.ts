import { describe, expect, it } from "vitest";
import { selfCommand, serviceUnit, unitArgument } from "./index.ts";

describe("timer", () => {
  it("quotes ExecStart arguments the way systemd reads them", () => {
    expect(unitArgument("/home/a b/Imageladen.AppImage")).toBe('"/home/a b/Imageladen.AppImage"');
    expect(unitArgument('50% "$HOME"\\x')).toBe('"50%% \\"$$HOME\\"\\\\x"');
  });

  it("starts the AppImage it runs from, the binary, or Bun with the script", () => {
    expect(selfCommand({ APPIMAGE: "/opt/Imageladen.AppImage" }, "/x/main.ts", "/bin/bun")).toEqual([
      "/opt/Imageladen.AppImage",
    ]);
    expect(selfCommand({}, "/$bunfs/root/laden", "/usr/local/bin/laden")).toEqual(["/usr/local/bin/laden"]);
    expect(selfCommand({}, "/repo/server/main.ts", "/bin/bun")).toEqual(["/bin/bun", "/repo/server/main.ts"]);
    expect(serviceUnit(["/bin/laden"])).toContain('ExecStart="/bin/laden" "update" "--scheduled"');
  });

  it("ignores an APPIMAGE inherited from another AppImage that started it", () => {
    // The AppImage runtime sets APPIMAGE and APPDIR for every child, so a terminal that is an AppImage passes
    // them on to a `laden` started in it
    const env = { APPIMAGE: "/home/u/Applications/Terminal.AppImage", APPDIR: "/tmp/.mount_TermXy" };
    expect(selfCommand(env, "/$bunfs/root/laden", "/usr/local/bin/laden")).toEqual(["/usr/local/bin/laden"]);
    expect(selfCommand(env, "/repo/server/main.ts", "/bin/bun")).toEqual([
      "/bin/bun",
      "/repo/server/main.ts",
    ]);
    expect(
      selfCommand(
        { APPIMAGE: "/opt/Imageladen.AppImage", APPDIR: "/tmp/.mount_ImageA" },
        "/$bunfs/root/laden",
        "/tmp/.mount_ImageA/usr/bin/laden",
      ),
    ).toEqual(["/opt/Imageladen.AppImage"]);
  });
});
