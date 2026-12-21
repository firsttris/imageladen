import { describe, expect, it } from "vitest";
import { CARD_ROW, cardsToFill, columnsFor, rowsOf, storedView } from "./layout.ts";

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

  it("fills full rows down to the window's bottom, between two and six rows", () => {
    expect(cardsToFill({ width: 1780, height: 600 })).toBe(6 * 5);
    expect(cardsToFill({ width: 1780, height: 0 })).toBe(6 * 2);
    expect(cardsToFill({ width: 1780, height: -300 })).toBe(6 * 2);
    expect(cardsToFill({ width: 1780, height: 5000 })).toBe(6 * 6);
    expect(cardsToFill({ width: 300, height: 3 * CARD_ROW })).toBe(3);
  });
});
