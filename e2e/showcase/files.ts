import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import sharp from "sharp";
import { showcaseCatalog, showcaseFeatured, showcaseReadme } from "./catalog.ts";
import { icons } from "./icons.ts";
import { kapitaenBattle, kapitaenHarbour, kapitaenTitle, sternwarte } from "./pictures.ts";

/** Writes the showcase as a catalog folder: catalog.json, featured.json, the icons and the hero's picture */
export function writeShowcase(folder: string) {
  const files = {
    "catalog.json": JSON.stringify(showcaseCatalog),
    "featured.json": JSON.stringify(showcaseFeatured),
    "screenshots/sternwarte.svg": sternwarte,
    ...Object.fromEntries(Object.entries(icons).map(([id, icon]) => [`icons/${id}.svg`, icon])),
  };
  for (const [name, content] of Object.entries(files)) {
    mkdirSync(dirname(join(folder, name)), { recursive: true });
    writeFileSync(join(folder, name), content);
  }
}

/** As PNG: an SVG in a README counts as a badge or logo, not as a screenshot (server/github/readme-urls.ts) */
const png = (svg: string) => async () =>
  new Response(new Uint8Array(await sharp(Buffer.from(svg)).png().toBuffer()), {
    headers: { "content-type": "image/png" },
  });

/** What the fake GitHub answers for the showcase, in place of the tests' README and picture */
export const showcaseRoutes: Record<string, () => Response | Promise<Response>> = {
  "/raw/seefahrt/kapitaen/main/README.md": () => new Response(showcaseReadme),
  "/raw/seefahrt/kapitaen/main/docs/title.png": png(kapitaenTitle),
  "/raw/seefahrt/kapitaen/main/docs/battle.png": png(kapitaenBattle),
  "/raw/seefahrt/kapitaen/main/docs/harbour.png": png(kapitaenHarbour),
};
