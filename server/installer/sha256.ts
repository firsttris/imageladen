/** After so many bytes others get their turn: a large file would hold up the service for a second or more */
const PAUSE_EVERY = 8 * 1024 * 1024;

/** `sha256:<hex>` of a file, as GitHub writes the digest of a release's file */
export async function sha256(file: string): Promise<string> {
  const hasher = new Bun.CryptoHasher("sha256");
  // let: what has been read since the last pause
  let read = 0;
  for await (const chunk of Bun.file(file).stream()) {
    hasher.update(chunk);
    read += chunk.byteLength;
    if (read >= PAUSE_EVERY) {
      read = 0;
      await new Promise((resolve) => setImmediate(resolve));
    }
  }
  return `sha256:${hasher.digest("hex")}`;
}
