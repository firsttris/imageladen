/** Runs `work` on every item, at most `limit` at a time; the results come in the order of the items */
export async function inPool<T, R>(limit: number, items: T[], work: (item: T) => Promise<R>): Promise<R[]> {
  const results = new Array<R>(items.length);
  // One iterator for all workers: each takes the next item that nobody has taken
  const queue = items.entries();
  const worker = async () => {
    for (const [index, item] of queue) results[index] = await work(item);
  };
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker));
  return results;
}
