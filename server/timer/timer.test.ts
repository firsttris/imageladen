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
});
