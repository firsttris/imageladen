import { describe, expect, it } from "vitest";
import { keyStep, step } from "./gallery.ts";

describe("step", () => {
  it("moves through the pictures and goes round at both ends", () => {
    expect(step(0, 1, 3)).toBe(1);
    expect(step(2, 1, 3)).toBe(0);
    expect(step(0, -1, 3)).toBe(2);
    expect(step(0, 1, 1)).toBe(0);
    expect(step(0, -1, 0)).toBe(0);
  });
});

describe("keyStep", () => {
  it("knows the arrow keys only", () => {
    expect(keyStep("ArrowRight")).toBe(1);
    expect(keyStep("ArrowLeft")).toBe(-1);
    expect(keyStep("Enter")).toBeUndefined();
  });
});
