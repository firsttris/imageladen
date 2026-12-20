import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { openApp } from "./open.ts";

const folder = () => mkdtempSync(join(tmpdir(), "imageladen-open-"));

/** A stand-in AppImage whose runtime finds no libfuse2, unless it is asked to extract and run */
function withoutFuse(dir: string) {
  const file = join(dir, "app.AppImage");
  writeFileSync(
    file,
    `#!/bin/sh
if [ "$1" = "--appimage-extract-and-run" ]; then echo started > "${dir}/started"; exit 0; fi
echo "dlopen(): error loading libfuse.so.2" >&2
echo "AppImages require FUSE to run." >&2
exit 127
`,
    { mode: 0o755 },
  );
  return file;
}

describe("openApp", () => {
  it("survives a file that is gone", async () => {
    const dir = folder();
    const uncaught: unknown[] = [];
    const record = (error: unknown) => uncaught.push(error);
    process.on("uncaughtException", record);
    try {
      expect(await openApp(join(dir, "gone.AppImage"), { env: {}, log: join(dir, "log") })).toEqual({
        ok: false,
        code: "open_failed",
      });
    } finally {
      process.off("uncaughtException", record);
    }
    expect(uncaught).toEqual([]);
  });

  it("reports a missing libfuse2 and starts the app unpacked when asked", async () => {
    const dir = folder();
    const file = withoutFuse(dir);
    expect(await openApp(file, { env: {}, log: join(dir, "log") })).toEqual({
      ok: false,
      code: "fuse_missing",
    });
    expect(await openApp(file, { env: {}, log: join(dir, "log"), extractAndRun: true })).toEqual({
      ok: true,
    });
    expect(readFileSync(join(dir, "started"), "utf8")).toBe("started\n");
  });

  it("counts an app still running after the watch as started, and keeps its variables out", async () => {
    const dir = folder();
    const file = join(dir, "long.AppImage");
    writeFileSync(file, `#!/bin/sh\nenv > "${dir}/env"\nsleep 1\n`, { mode: 0o755 });
    const env = { PATH: process.env.PATH, IMAGELADEN_GITHUB_TOKEN: "secret", KEEP: "1" };
    expect(await openApp(file, { env, log: join(dir, "log"), watchMs: 300 })).toEqual({ ok: true });
    const seen = readFileSync(join(dir, "env"), "utf8");
    expect(seen).toContain("KEEP=1");
    expect(seen).not.toContain("IMAGELADEN_");
  });
});
