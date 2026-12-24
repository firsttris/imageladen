import { describe, expect, it } from "vitest";
import { inPool } from "./pool.ts";

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

describe("inPool", () => {
  it("keeps the order of the items and never runs more than the limit at once", async () => {
    const running = new Set<number>();
    const seen: number[] = [];
    const results = await inPool(3, [30, 5, 20, 1, 10, 2], async (ms) => {
      running.add(ms);
      seen.push(running.size);
      await wait(ms);
      running.delete(ms);
      return ms * 2;
    });
    expect(results).toEqual([60, 10, 40, 2, 20, 4]);
    expect(Math.max(...seen)).toBe(3);
  });

  it("does nothing without items", async () => {
    expect(await inPool(3, [], async () => 1)).toEqual([]);
  });
});
