import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { createContext } from "../context.ts";
import { applySettings } from "../settings/apply.ts";
import { opensAppImages, setOpensAppImages } from "./index.ts";

/** A temporary HOME; `setUp` writes Imageladen's start menu entry as its first start does */
function home(env: Record<string, string> = {}, setUp = true) {
  const folder = mkdtempSync(join(tmpdir(), "imageladen-handler-"));
  if (setUp) {
    mkdirSync(join(folder, ".local", "share", "applications"), { recursive: true });
    writeFileSync(
      join(folder, ".local", "share", "applications", "imageladen-imageladen.desktop"),
      "[Desktop Entry]\n",
    );
  }
  mkdirSync(join(folder, ".config"), { recursive: true });
  const ctx = createContext({ env: { HOME: folder, ...env } });
  const list = (name = "mimeapps.list") => join(folder, ".config", name);
  return { ctx, list, read: (name?: string) => readFileSync(list(name), "utf8") };
}

describe("AppImage files opened with Imageladen", () => {
  it("is off until switched on, and on puts Imageladen first with the app before kept behind it", () => {
    const { ctx, list, read } = home();
    writeFileSync(list(), "[Default Applications]\napplication/vnd.appimage=it.mijorus.gearlever.desktop;\n");
    expect(opensAppImages(ctx)).toBe(false);
    expect(setOpensAppImages(ctx, true)).toEqual({ ok: true });
    expect(opensAppImages(ctx)).toBe(true);
    expect(read()).toContain(
      "application/vnd.appimage=imageladen-imageladen.desktop;it.mijorus.gearlever.desktop;",
    );
    expect(setOpensAppImages(ctx, false)).toEqual({ ok: true });
    expect(opensAppImages(ctx)).toBe(false);
    expect(read()).toBe("[Default Applications]\napplication/vnd.appimage=it.mijorus.gearlever.desktop;\n");
  });

  it("creates the list when there is none", () => {
    const { ctx, read } = home();
    expect(setOpensAppImages(ctx, true)).toEqual({ ok: true });
    expect(read()).toContain("application/x-iso9660-appimage=imageladen-imageladen.desktop;");
    expect(opensAppImages(ctx)).toBe(true);
  });

  it("also changes the desktop's own list where it names the types, as that one wins", () => {
    const { ctx, list, read } = home({ XDG_CURRENT_DESKTOP: "KDE" });
    writeFileSync(
      list("kde-mimeapps.list"),
      "[Default Applications]\napplication/vnd.appimage=org.kde.ark.desktop;\n",
    );
    expect(setOpensAppImages(ctx, true)).toEqual({ ok: true });
    expect(opensAppImages(ctx)).toBe(true);
    expect(read("kde-mimeapps.list")).toContain("=imageladen-imageladen.desktop;org.kde.ark.desktop;");
    expect(setOpensAppImages(ctx, false)).toEqual({ ok: true });
    expect(read("kde-mimeapps.list")).toBe(
      "[Default Applications]\napplication/vnd.appimage=org.kde.ark.desktop;\n",
    );
  });

  it("is null and refuses to switch on before Imageladen has its start menu entry", () => {
    const { ctx } = home({}, false);
    expect(opensAppImages(ctx)).toBeNull();
    expect(setOpensAppImages(ctx, true)).toMatchObject({ ok: false, code: "self_not_set_up" });
  });

  it("follows XDG_CONFIG_HOME", () => {
    const config = mkdtempSync(join(tmpdir(), "imageladen-config-"));
    const { ctx } = home({ XDG_CONFIG_HOME: config });
    expect(setOpensAppImages(ctx, true)).toEqual({ ok: true });
    expect(readFileSync(join(config, "mimeapps.list"), "utf8")).toContain("imageladen-imageladen.desktop");
  });

  it("switching off takes Imageladen out even where it is the default for only one of the types", () => {
    const { ctx, list, read } = home();
    writeFileSync(
      list(),
      "[Default Applications]\napplication/vnd.appimage=it.mijorus.gearlever.desktop;\napplication/x-iso9660-appimage=imageladen-imageladen.desktop;\n",
    );
    expect(applySettings(ctx, { openAppImages: false }).handler).not.toMatchObject({ ok: false });
    expect(read()).not.toContain("imageladen-imageladen.desktop");
  });
});
