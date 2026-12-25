import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { appImage, binary, DOWNLOAD, fakeRunner, RELEASES, release, setup } from "./testing.ts";

/*
 * Acceptance of step 6 (PLAN.md): the settings, the daily timer and what it runs, through the command line
 * with a temporary HOME, a fake GitHub and systemctl and notify-send recorded instead of run.
 */

const units = (home: string) => join(home, ".config", "systemd", "user");

/** What `laden settings --json` shows before anything is set */
const defaults = (home: string) => ({
  githubToken: { set: false, fromEnvironment: false, refused: false },
  defaultMode: "auto",
  scanFolders: [join(home, "AppImages"), join(home, "Downloads")],
  installFolder: join(home, "Applications"),
  notifications: true,
  ownWindow: true,
  language: "system",
  theme: "system",
  dailyCheck: false,
  openAppImages: null,
  home,
});

describe("laden settings", () => {
  it("shows the defaults and never prints the token", async () => {
    const { run, json, out, home } = setup();
    expect(await run("settings", "--json")).toBe(0);
    expect(json()).toEqual(defaults(home));
    expect(await run("settings", "set", "github-token", "ghp_secret")).toBe(0);
    expect(out.at(-1)).toContain("github-token    set");
    expect(out.join("\n")).not.toContain("ghp_secret");
    expect(await run("settings", "unset", "github-token", "--json")).toBe(0);
    expect(json().githubToken.set).toBe(false);
  });

  it("changes the default mode, the scan folders and notifications, and refuses values that do not fit", async () => {
    const { run, json } = setup();
    expect(await run("settings", "set", "default-mode", "notify")).toBe(0);
    expect(await run("settings", "set", "scan-folders", "/data/apps:/opt/images")).toBe(0);
    expect(await run("settings", "set", "notifications", "off")).toBe(0);
    expect(await run("settings", "set", "own-window", "off")).toBe(0);
    expect(await run("settings", "set", "install-folder", "/data/apps/", "--json")).toBe(0);
    expect(json()).toMatchObject({
      installFolder: "/data/apps",
      defaultMode: "notify",
      scanFolders: ["/data/apps", "/opt/images"],
      notifications: false,
      ownWindow: false,
    });
    expect(await run("settings", "set", "default-mode", "often")).toBe(2);
    expect(await run("settings", "set", "scan-folders", "relative/path")).toBe(2);
    expect(await run("settings", "set", "notifications", "yes")).toBe(2);
    expect(await run("settings", "set", "own-window", "maybe")).toBe(2);
    expect(await run("settings", "set", "install-folder", "apps")).toBe(2);
    expect(await run("settings", "set", "colour", "red")).toBe(2);
    expect(await run("settings", "unset", "default-mode")).toBe(2);
  });

  it("takes the help's example, where the shell leaves a ~ after the colon unexpanded", async () => {
    // `laden settings set scan-folders ~/Downloads:~/Software`: bash expands only the first ~
    const { run, json, home } = setup();
    expect(await run("settings", "set", "scan-folders", `${home}/Downloads:~/Software`, "--json")).toBe(0);
    expect(json().scanFolders).toEqual([join(home, "Downloads"), join(home, "Software")]);
  });

  it("gives a newly installed app the default mode", async () => {
    const { run, json } = setup();
    await run("settings", "set", "default-mode", "manual");
    expect(await run("install", "kapitaen", "--json")).toBe(0);
    expect(await run("list", "--json")).toBe(0);
    expect(json()[0].mode).toBe("manual");
  });

  it("sets the daily check up as a systemd user timer and takes it away again", async () => {
    const { run, json, home, commands } = setup();
    expect(await run("settings", "set", "daily-check", "on", "--json")).toBe(0);
    expect(json().dailyCheck).toBe(true);
    const timer = readFileSync(join(units(home), "imageladen-update.timer"), "utf8");
    expect(timer).toContain("OnCalendar=daily");
    expect(timer).toContain("Persistent=true");
    const service = readFileSync(join(units(home), "imageladen-update.service"), "utf8");
    expect(service).toMatch(/^ExecStart=".+" "update" "--scheduled"$/m);
    expect(commands).toEqual([
      ["systemctl", "--user", "enable", "imageladen-update.timer"],
      ["systemctl", "--user", "daemon-reload"],
      ["systemctl", "--user", "start", "imageladen-update.timer"],
    ]);
    expect(await run("settings", "set", "daily-check", "off", "--json")).toBe(0);
    expect(json().dailyCheck).toBe(false);
    expect(existsSync(join(units(home), "imageladen-update.timer"))).toBe(false);
    expect(commands.at(-2)).toEqual(["systemctl", "--user", "disable", "--now", "imageladen-update.timer"]);
  });

  it("sets the timer up for the next login without a running user manager, and refuses without systemctl", async () => {
    // What systemctl does over SSH or in a container: enable only links files, start needs the bus
    const noBus = setup(
      {},
      fakeRunner((_, args) => ({
        ok: args[1] === "enable",
        missing: false,
        output: "Failed to connect to bus: No medium found",
      })),
    );
    expect(await noBus.run("settings", "set", "daily-check", "on")).toBe(0);
    expect(noBus.out.at(-1)).toContain("starts with the next login");
    expect(existsSync(join(units(noBus.home), "imageladen-update.timer"))).toBe(true);
    expect(await noBus.run("settings", "set", "daily-check", "off")).toBe(0);
    expect(noBus.out.at(-1)).not.toContain("next login");
    expect(existsSync(join(units(noBus.home), "timers.target.wants", "imageladen-update.timer"))).toBe(false);

    const missing = setup(
      {},
      fakeRunner(() => ({ ok: false, missing: true, output: "" })),
    );
    expect(await missing.run("settings", "set", "daily-check", "on", "--json")).toBe(1);
    expect(missing.json().error.code).toBe("timer_failed");
    expect(existsSync(join(units(missing.home), "imageladen-update.timer"))).toBe(false);
    expect(existsSync(join(units(missing.home), "imageladen-update.service"))).toBe(false);
  });

  it("makes Imageladen the default for AppImage files and gives them back, once it is set up", async () => {
    const { run, json, err, home } = setup();
    expect(await run("settings", "set", "open-appimages", "on")).not.toBe(0);
    expect(err.join("\n")).toContain("no start menu entry");
    const entries = join(home, ".local", "share", "applications");
    mkdirSync(entries, { recursive: true });
    writeFileSync(join(entries, "imageladen-imageladen.desktop"), "[Desktop Entry]\n");
    expect(await run("settings", "set", "open-appimages", "on", "--json")).toBe(0);
    expect(json().openAppImages).toBe(true);
    const list = join(home, ".config", "mimeapps.list");
    expect(readFileSync(list, "utf8")).toContain("application/vnd.appimage=imageladen-imageladen.desktop;");
    expect(await run("settings", "set", "open-appimages", "off", "--json")).toBe(0);
    expect(json().openAppImages).toBe(false);
    expect(readFileSync(list, "utf8")).not.toContain("imageladen-imageladen.desktop");
  });
});

describe("laden update --scheduled", () => {
  it("updates auto apps, names notify apps in a notification and leaves manual apps alone", async () => {
    const { run, json, routes, commands } = setup();
    expect(await run("install", "kapitaen", "--version", "v1.1.0")).toBe(0);
    routes[RELEASES] = { body: JSON.stringify([release("v1.3.0"), release("v1.2.0"), release("v1.1.0")]) };
    routes[`${DOWNLOAD}/v1.3.0/k.AppImage`] = binary(appImage);

    expect(await run("mode", "kapitaen", "notify")).toBe(0);
    expect(await run("update", "--scheduled", "--json")).toBe(0);
    expect(json()).toEqual({
      updated: [],
      available: [{ app: "kapitaen", latest: "v1.3.0" }],
      failed: [],
      choose: [],
      unchecked: [],
    });
    expect(commands.at(-1)).toEqual([
      "notify-send",
      "--app-name=Imageladen",
      "Imageladen",
      "Updates available: Kapitän",
    ]);

    expect(await run("mode", "kapitaen", "manual")).toBe(0);
    const before = commands.length;
    expect(await run("update", "--scheduled", "--json")).toBe(0);
    expect(json()).toEqual({ updated: [], available: [], failed: [], choose: [], unchecked: [] });
    expect(commands.length).toBe(before);

    expect(await run("mode", "kapitaen", "auto")).toBe(0);
    expect(await run("update", "--scheduled", "--json")).toBe(0);
    expect(json().updated).toEqual([{ app: "kapitaen", from: "v1.1.0", to: "v1.3.0" }]);
    expect(commands.at(-1)?.at(-1)).toBe("Updated: Kapitän");
  });

  it("ends with an error without a network, so that systemd tries again, and says nothing of an old update", async () => {
    const { run, json, routes, commands } = setup();
    await run("install", "kapitaen", "--version", "v1.1.0");
    expect(await run("list", "--updates")).toBe(0);
    routes[RELEASES] = { status: 503 };
    const before = commands.length;
    expect(await run("update", "--scheduled", "--json")).toBe(5);
    expect(json().error).toMatchObject({
      code: "check_failed",
      unchecked: [{ app: "kapitaen", code: "github_unavailable" }],
    });
    expect(commands).toHaveLength(before);
  });

  it("says each thing once when systemd repeats the run", async () => {
    const { run, json, routes, commands } = setup();
    await run("install", "kapitaen", "--version", "v1.1.0");
    await run("mode", "kapitaen", "notify");
    routes[RELEASES] = { body: JSON.stringify([release("v1.2.0"), release("v1.1.0")]) };
    expect(await run("update", "--scheduled")).toBe(0);
    expect(await run("update", "--scheduled", "--json")).toBe(0);
    expect(json().available).toHaveLength(1);
    expect(commands.filter((command) => command[0] === "notify-send")).toHaveLength(1);
  });

  it("sends no notification when they are switched off", async () => {
    const { run, routes, commands } = setup();
    expect(await run("install", "kapitaen", "--version", "v1.1.0")).toBe(0);
    routes[RELEASES] = { body: JSON.stringify([release("v1.2.0"), release("v1.1.0")]) };
    await run("settings", "set", "notifications", "off");
    expect(await run("update", "--scheduled")).toBe(0);
    expect(commands.filter((command) => command[0] === "notify-send")).toEqual([]);
  });
});
