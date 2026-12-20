import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { openDatabase } from "../db/client.ts";
import { settings } from "../db/schema.ts";
import { defaultSettings, readSettings, storedToken, writeSettings } from "./index.ts";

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

  it("falls back to the default for a stored value that no longer fits", () => {
    const db = database();
    db.insert(settings).values({ key: "defaultMode", value: '"often"' }).run();
    db.insert(settings).values({ key: "scanFolders", value: "not json" }).run();
    db.insert(settings).values({ key: "githubToken", value: "42" }).run();
    expect(readSettings(db, "/home/x")).toEqual(defaultSettings("/home/x"));
    expect(storedToken(db)).toBeUndefined();
  });
});
