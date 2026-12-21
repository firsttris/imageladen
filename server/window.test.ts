import { describe, expect, it } from "vitest";
import { openWindow, WAYLAND_APP_ID, windowClass, windowCommand, withWindowClass } from "./window.ts";

const dirs = { data: "/home/u/.local/share/imageladen", home: "/home/u" };
const url = "http://127.0.0.1:47800/?token=t";
const only =
  (...paths: string[]) =>
  (path: string) =>
    paths.includes(path);

describe("own window", () => {
  it("opens an installed Chromium browser in app mode with its own profile", () => {
    const [command, args] =
      windowCommand(url, dirs, { exists: only("/usr/bin/chromium"), flatpaks: () => [] }) ?? [];
    expect(command).toBe("/usr/bin/chromium");
    expect(args).toContain(`--app=${url}`);
    expect(args).toContain("--user-data-dir=/home/u/.local/share/imageladen/window");
    expect(args).toContain("--class=Imageladen");
  });

  it("prefers Chrome over Chromium, and an installed browser over a Flatpak", () => {
    const exists = only("/usr/bin/chromium", "/usr/bin/google-chrome-stable");
    expect(windowCommand(url, dirs, { exists, flatpaks: () => ["org.chromium.Chromium"] })?.[0]).toBe(
      "/usr/bin/google-chrome-stable",
    );
  });

  it("runs a Flatpak browser with the profile in its own data folder", () => {
    const [command, args] =
      windowCommand(url, dirs, {
        exists: only(),
        flatpaks: () => ["org.mozilla.firefox", "com.brave.Browser"],
      }) ?? [];
    expect(command).toBe("flatpak");
    expect(args?.slice(0, 2)).toEqual(["run", "com.brave.Browser"]);
    expect(args).toContain("--user-data-dir=/home/u/.var/app/com.brave.Browser/data/imageladen-window");
  });

  it("keeps the profile of the Chromium snap where the snap may write, not in a hidden folder", () => {
    // Ubuntu's /usr/bin/chromium-browser only starts the snap, whose home interface leaves out hidden folders
    const [command, args] =
      windowCommand(url, dirs, {
        exists: only("/usr/bin/chromium-browser", "/snap/bin/chromium"),
        flatpaks: () => [],
      }) ?? [];
    expect(command).toBe("/snap/bin/chromium");
    expect(args).toContain("--user-data-dir=/home/u/snap/chromium/common/imageladen-window");
  });

  it("has no window without a Chromium browser", () => {
    expect(
      windowCommand(url, dirs, { exists: only(), flatpaks: () => ["org.mozilla.firefox"] }),
    ).toBeUndefined();
  });
});

describe("opening the interface", () => {
  const started: string[] = [];
  const launcher = (command: string) => {
    started.push(command);
    return true;
  };
  const tab = (ok: boolean) => () => {
    started.push("tab");
    return ok;
  };

  it("opens the window when wanted and possible", () => {
    started.length = 0;
    const opened = openWindow(url, {
      ownWindow: true,
      dirs,
      launcher,
      openTab: tab(true),
      exists: only("/usr/bin/chromium"),
      flatpaks: () => [],
    });
    expect(opened).toBe("window");
    expect(started).toEqual(["/usr/bin/chromium"]);
  });

  it("opens a tab when the setting says so, even with a Chromium browser", () => {
    started.length = 0;
    const opened = openWindow(url, {
      ownWindow: false,
      dirs,
      launcher,
      openTab: tab(true),
      exists: only("/usr/bin/chromium"),
      flatpaks: () => [],
    });
    expect(opened).toBe("tab");
    expect(started).toEqual(["tab"]);
  });

  it("falls back to a tab without a Chromium browser, or when it cannot start", () => {
    expect(
      openWindow(url, {
        ownWindow: true,
        dirs,
        launcher,
        openTab: tab(true),
        exists: only(),
        flatpaks: () => [],
      }),
    ).toBe("tab");
    const failing = () => false;
    expect(
      openWindow(url, {
        ownWindow: true,
        dirs,
        launcher: failing,
        openTab: tab(true),
        exists: only("/usr/bin/chromium"),
        flatpaks: () => [],
      }),
    ).toBe("tab");
  });

  it("says when nothing could be opened", () => {
    expect(openWindow(url, { ownWindow: false, dirs, launcher, openTab: tab(false) })).toBe("none");
  });
});

describe("taskbar", () => {
  it("names the window class X11 uses, and Chrome's app id under Wayland", () => {
    expect(windowClass({ XDG_SESSION_TYPE: "x11" })).toBe("Imageladen");
    expect(windowClass({ XDG_SESSION_TYPE: "wayland" })).toBe(WAYLAND_APP_ID);
    expect(windowClass({ WAYLAND_DISPLAY: "wayland-0" })).toBe(WAYLAND_APP_ID);
    expect(windowClass({ DISPLAY: ":0" })).toBe("Imageladen");
    // The daily timer runs without a session; it leaves the entry as the last start wrote it
    expect(windowClass({ HOME: "/home/someone" })).toBeUndefined();
  });

  it("replaces the StartupWMClass, or adds it to the Desktop Entry group before the actions", () => {
    const entry =
      "[Desktop Entry]\nName=Imageladen\nStartupWMClass=Imageladen\n\n[Desktop Action updates]\nName=Check\n";
    expect(withWindowClass(entry, WAYLAND_APP_ID)).toBe(
      entry.replace("=Imageladen\n\n", `=${WAYLAND_APP_ID}\n\n`),
    );
    const without = "[Desktop Entry]\nName=Imageladen\n\n[Desktop Action updates]\nName=Check\n";
    expect(withWindowClass(without, "Imageladen")).toBe(
      "[Desktop Entry]\nName=Imageladen\nStartupWMClass=Imageladen\n\n[Desktop Action updates]\nName=Check\n",
    );
  });
});
