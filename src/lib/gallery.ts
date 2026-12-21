/** The picture `delta` places from `index`, going round at both ends */
export const step = (index: number, delta: number, length: number): number =>
  length === 0 ? 0 : (((index + delta) % length) + length) % length;

/** The key that moves the large view, or closes it (the dialog closes itself on Escape) */
export const keyStep = (key: string): number | undefined =>
  key === "ArrowRight" ? 1 : key === "ArrowLeft" ? -1 : undefined;
