import { describe, expect, it } from "vitest";
import { columnsFor, rowsOf, storedView } from "./layout.ts";

describe("layout", () => {
  it("fits as many card columns as the width allows, at least one", () => {
    expect(columnsFor(0)).toBe(1);
    expect(columnsFor(279)).toBe(1);
    expect(columnsFor(572)).toBe(2);
    expect(columnsFor(571)).toBe(1);
    expect(columnsFor(1100)).toBe(3);
    expect(columnsFor(1156)).toBe(4);
  });

  it("cuts the items into rows, the last one shorter", () => {
    expect(rowsOf([1, 2, 3, 4, 5], 2)).toEqual([[1, 2], [3, 4], [5]]);
    expect(rowsOf([], 3)).toEqual([]);
    expect(rowsOf([1, 2], 0)).toEqual([[1], [2]]);
  });

  it("reads the stored view, grid by default", () => {
    expect(storedView("list")).toBe("list");
    expect(storedView(null)).toBe("grid");
    expect(storedView("tiles")).toBe("grid");
  });
});
