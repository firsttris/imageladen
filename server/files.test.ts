import {
  closeSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  openSync,
  readdirSync,
  readFileSync,
  statSync,
  utimesSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { isDiskFull, keep, moveFile, replaceFile, writeAll } from "./files.ts";
import { acquireLock } from "./installer/lock.ts";
import { dropOldParts } from "./installer/parts.ts";

const temp = () => mkdtempSync(join(tmpdir(), "imageladen-files-"));

describe("writing files", () => {
  it("reports a full disk, also when SQLite says it behind another error", () => {
    const fd = openSync("/dev/full", "w");
    const error = (() => {
      try {
        writeAll(fd, new Uint8Array(10));
      } catch (caught) {
        return caught;
      } finally {
        closeSync(fd);
      }
    })();
    expect(isDiskFull(error)).toBe(true);
    const sqlite = Object.assign(new Error("full"), { code: "SQLITE_FULL" });
    expect(isDiskFull(new Error("query failed", { cause: sqlite }))).toBe(true);
    expect(isDiskFull(new Error("something else"))).toBe(false);
  });

  it("moves a file, and says when it is gone", async () => {
    const dir = temp();
    writeFileSync(join(dir, "a"), "a");
    expect(await moveFile(join(dir, "a"), join(dir, "b"))).toBe("moved");
    expect(await moveFile(join(dir, "a"), join(dir, "c"))).toBe("gone");
    expect(readdirSync(dir)).toEqual(["b"]);
  });

  it("puts files back as they were, with their mode, and takes new ones away", () => {
    const dir = temp();
    const [old, fresh] = [join(dir, "old"), join(dir, "fresh")];
    writeFileSync(old, "before", { mode: 0o755 });
    const before = keep([old, fresh]);
    replaceFile(old, "after");
    replaceFile(fresh, "new");
    before.putBack();
    before.forget();
    expect(readFileSync(old, "utf8")).toBe("before");
    expect(statSync(old).mode & 0o777).toBe(0o755);
    expect(readdirSync(dir)).toEqual(["old"]);
  });
});

describe("dropOldParts", () => {
  it("drops what nobody went on with, and the folder of an app that was never installed", () => {
    const dir = temp();
    const put = (app: string, name: string, days: number) => {
      mkdirSync(join(dir, app), { recursive: true });
      const file = join(dir, app, name);
      writeFileSync(file, "x");
      const time = new Date(Date.now() - days * 24 * 60 * 60 * 1000);
      utimesSync(file, time, time);
      return file;
    };
    put("never", "v1.AppImage.part", 8);
    put("never", "v1.AppImage.part.from", 8);
    const fresh = put("app", "v2.AppImage.part", 1);
    // Begun long ago, gone on with yesterday
    put("app", "v2.AppImage.part.from", 30);
    // A browser's, and one another process is going on with
    const browser = put("firefox", "Krita.AppImage.part", 30);
    const busy = put("busy", "v1.AppImage.part", 30);
    put("busy", "v1.AppImage.part.from", 30);
    const locks = temp();
    const lock = acquireLock(locks, "busy");
    const old = Date.now() - 7 * 24 * 60 * 60 * 1000;
    dropOldParts(dir, locks, old);
    expect(readdirSync(dir).sort()).toEqual(["app", "busy", "firefox"]);
    expect([fresh, `${fresh}.from`, browser, busy].every((file) => existsSync(file))).toBe(true);
    lock?.release();
    dropOldParts(dir, locks, old);
    expect(existsSync(busy)).toBe(false);
    expect(() => dropOldParts(join(dir, "nope"), locks, 0)).not.toThrow();
  });
});
