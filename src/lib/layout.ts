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
