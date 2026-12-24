import { mkdirSync, mkdtempSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { createContext } from "./context.ts";
import { logFolder, tidyUp } from "./housekeeping.ts";

const DAY = 24 * 60 * 60 * 1000;
const newContext = () => createContext({ env: { HOME: mkdtempSync(join(tmpdir(), "imageladen-home-")) } });

describe("tidyUp", () => {
  it("drops GitHub's answers of more than a month ago, and the oldest beyond the limit", () => {
    const ctx = newContext();
    const now = 100 * DAY;
    const put = (url: string, fetchedAt: number) =>
      ctx.github.cache.put(url, { etag: null, body: url, fetchedAt });
    put("old", now - 31 * DAY);
    put("third", now - 3 * DAY);
    put("second", now - 2 * DAY);
    put("first", now - DAY);
    tidyUp(ctx, now, 2);
    const kept = ["old", "third", "second", "first"].filter((url) => ctx.github.cache.get(url));
    expect(kept).toEqual(["second", "first"]);
  });

  it("keeps the end of a long log and leaves a short one alone", () => {
    const ctx = newContext();
    mkdirSync(logFolder(ctx), { recursive: true });
    const long = join(logFolder(ctx), "long.log");
    const short = join(logFolder(ctx), "short.log");
    writeFileSync(long, `${"x".repeat(2 * 1024 * 1024)}the end`);
    writeFileSync(short, "all of it");
    tidyUp(ctx);
    expect(statSync(long).size).toBe(128 * 1024);
    expect(readFileSync(long, "utf8").endsWith("xthe end")).toBe(true);
    expect(readFileSync(short, "utf8")).toBe("all of it");
  });

  it("does nothing on a fresh system", () => {
    expect(() => tidyUp(newContext())).not.toThrow();
  });
});
