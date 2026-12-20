import { existsSync, mkdirSync } from "node:fs";
import { join } from "node:path";
import sharp from "sharp";

export const ICON_SIZE = 128;

/** Resizes the AM icons of the given ids to ICON_SIZE WebP images in `out`, a few at a time; returns the ids written */
export async function resizeIcons(
  ids: string[],
  source: string,
  out: string,
  concurrency = 16,
): Promise<string[]> {
  mkdirSync(out, { recursive: true });
  const queue = ids.filter((id) => existsSync(join(source, `${id}.png`)));
  const done: string[] = [];
  const worker = async (): Promise<void> => {
    const id = queue.shift();
    if (id === undefined) return;
    try {
      await sharp(join(source, `${id}.png`))
        .resize(ICON_SIZE, ICON_SIZE, { fit: "contain", background: { r: 0, g: 0, b: 0, alpha: 0 } })
        .webp({ quality: 80, alphaQuality: 90 })
        .toFile(join(out, `${id}.webp`));
      done.push(id);
    } catch (error) {
      console.error(`icon ${id}: ${(error as Error).message}`);
    }
    return worker();
  };
  await Promise.all(Array.from({ length: concurrency }, worker));
  return done.toSorted();
}
