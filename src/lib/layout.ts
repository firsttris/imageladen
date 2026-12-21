/** Columns of app cards that fit a width: cards at least `min` wide with `gap` between them, at least one */
export const columnsFor = (width: number, min = 280, gap = 12): number =>
  Math.max(1, Math.floor((width + gap) / (min + gap)));

/** The items in rows of `columns`, for a virtual list of rows */
export function rowsOf<T>(items: T[], columns: number): T[][] {
  const size = Math.max(1, columns);
  return Array.from({ length: Math.ceil(items.length / size) }, (_, row) =>
    items.slice(row * size, row * size + size),
  );
}

export const views = ["grid", "list"] as const;
export type View = (typeof views)[number];

/** The view stored in the browser, grid when none or an unknown one is stored */
export const storedView = (value: string | null): View => (value === "list" ? "list" : "grid");

/** The height of a card on Discover, its rows' fixed height: room for a two-line summary */
export const CARD_HEIGHT = 128;

/** The height of a card row on Discover with the gap below it, in pixels */
export const CARD_ROW = CARD_HEIGHT + 12;

/**
 * How many cards fill full rows down to the bottom of the window: the columns that fit the width, times the rows
 * that fit the height left below the grid's top, at least `minRows` and at most `maxRows`
 */
export function cardsToFill(
  { width, height }: { width: number; height: number },
  { minRows = 2, maxRows = 6 } = {},
): number {
  const rows = Math.min(maxRows, Math.max(minRows, Math.ceil(height / CARD_ROW)));
  return columnsFor(width) * rows;
}
