import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { settingsUpdateSchema } from "../../shared/settings.ts";
import { openDatabase } from "../db/client.ts";
import { settings } from "../db/schema.ts";
import { createGithubContext } from "../github/index.ts";
import {
  alreadyTold,
  defaultSettings,
  isRefused,
  readSettings,
  setRefused,
  storedToken,
  writeSettings,
} from "./index.ts";

const database = () => openDatabase(join(mkdtempSync(join(tmpdir(), "imageladen-settings-")), "db.sqlite"));

describe("settings", () => {
  it("reads the defaults, stores a change and removes the token with null", () => {
    const db = database();
    expect(readSettings(db, "/home/x")).toEqual(defaultSettings("/home/x"));
    writeSettings(db, { githubToken: "t", defaultMode: "manual" });
    expect(readSettings(db, "/home/x")).toMatchObject({ githubToken: "t", defaultMode: "manual" });
    expect(storedToken(db)).toBe("t");
    writeSettings(db, { githubToken: null });
    expect(storedToken(db)).toBeUndefined();
  });

  it("uses the stored token when GitHub refuses the one of the environment, which is tried again after a day", () => {
    const db = database();
    const { token } = createGithubContext(db, { IMAGELADEN_GITHUB_TOKEN: "env" });
    writeSettings(db, { githubToken: "stored" });
    expect(token()).toBe("env");
    setRefused(db, "env", true);
    expect(token()).toBe("stored");
    setRefused(db, "stored", true);
    expect(token()).toBeUndefined();
    setRefused(db, "stored", false);
    expect(token()).toBe("stored");
    expect(isRefused(db, "env", Date.now() + 25 * 60 * 60 * 1000)).toBe(false);
  });

  it("notes what was told for half a day", () => {
    const db = database();
    expect([alreadyTold(db, "a", 1000), alreadyTold(db, "a", 2000), alreadyTold(db, "b", 2000)]).toEqual([
      false,
      true,
      false,
    ]);
    expect(alreadyTold(db, "a", 1000 + 13 * 60 * 60 * 1000)).toBe(false);
  });

  it("refuses a token that fits into no header", () => {
    expect(settingsUpdateSchema.safeParse({ githubToken: "ghp_abc…xyz" }).success).toBe(false);
    expect(settingsUpdateSchema.safeParse({ githubToken: "ghp_abcxyz" }).success).toBe(true);
  });

  it("falls back to the default for a stored value that no longer fits", () => {
    const db = database();
    db.insert(settings).values({ key: "defaultMode", value: '"often"' }).run();
    db.insert(settings).values({ key: "scanFolders", value: "not json" }).run();
    db.insert(settings).values({ key: "githubToken", value: "42" }).run();
    expect(readSettings(db, "/home/x")).toEqual(defaultSettings("/home/x"));
    expect(storedToken(db)).toBeUndefined();
  });
});
