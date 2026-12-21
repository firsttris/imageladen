import { describe, expect, it } from "vitest";
import { CARD_ROW, cardsThatFit, columnsFor, rowsOf, SHOW_ALL, storedView } from "./layout.ts";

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

  it("shows the full rows that fit above the window's bottom with Show all below them, one to six", () => {
    // n rows take n card rows less the last gap, then Show all
    const fits = (rows: number) => rows * CARD_ROW - 12 + SHOW_ALL;
    expect(cardsThatFit({ width: 1780, height: fits(5) })).toBe(6 * 5);
    expect(cardsThatFit({ width: 1780, height: fits(5) - 1 })).toBe(6 * 4);
    expect(cardsThatFit({ width: 1780, height: fits(6) + 5000 })).toBe(6 * 6);
    expect(cardsThatFit({ width: 1780, height: 0 })).toBe(6);
    expect(cardsThatFit({ width: 1780, height: -300 })).toBe(6);
    expect(cardsThatFit({ width: 300, height: fits(3) })).toBe(3);
  });
});
