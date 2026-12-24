/** Lets at most `limit` of the works given to it run at a time; the others wait for their turn, first come first served */
export function createGate(limit: number) {
  const waiting: (() => void)[] = [];
  const state = { running: 0 };
  const enter = () =>
    new Promise<void>((resolve) => {
      if (state.running < limit) {
        state.running += 1;
        resolve();
      } else waiting.push(resolve);
    });
  // The place goes straight to the next in line, so nobody slips in between
  const leave = () => {
    const next = waiting.shift();
    if (next) next();
    else state.running -= 1;
  };
  return async <R>(work: () => Promise<R>): Promise<R> => {
    await enter();
    try {
      return await work();
    } finally {
      leave();
    }
  };
}

/** Runs `work` on every item, at most `limit` at a time; the results come in the order of the items */
export function inPool<T, R>(limit: number, items: T[], work: (item: T) => Promise<R>): Promise<R[]> {
  const gate = createGate(limit);
  return Promise.all(items.map((item) => gate(() => work(item))));
}
