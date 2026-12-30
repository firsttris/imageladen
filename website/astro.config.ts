// docs/ as a website at https://firsttris.github.io/imageladen/docs/; most of it comes from
// @speicherstadt/docs (Speicherstadt/bausteine). .github/workflows/pages.yml publishes it with the demo and the catalog.
import { docsConfig } from "@speicherstadt/docs";
import { defineConfig } from "astro/config";
import { footer } from "./src/footer.ts";
import { nav } from "./src/nav.ts";
import { DESCRIPTION, LANGUAGES, REPO, SITE } from "./src/site.ts";

export default defineConfig(
  docsConfig({
    site: SITE,
    title: "Imageladen",
    description: DESCRIPTION,
    languages: LANGUAGES,
    // The app's green; as text 5:1 on white, 9:1 on black
    accent: { light: "#15803d", dark: "#22c55e" },
    repo: REPO,
    nav,
    footer,
    // What the old site served from docs/
    files: ["screenshot-*.png", "assets/icon.svg", "assets/favicon.png"],
    pictures: "screenshot-*.png",
    previewImage: "screenshot-discover.png",
    starlight: { logo: { src: "../docs/assets/icon.svg" } },
  }),
);
