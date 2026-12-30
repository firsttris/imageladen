import { defineCollection } from "astro:content";
import { titles } from "@speicherstadt/docs";
import { docsLoader, pageSchema } from "@speicherstadt/docs/content";
import { nav } from "./nav.ts";
import { LANGUAGES } from "./site.ts";

export const collections = {
  docs: defineCollection({
    // Not every .md in docs/ is a page: PLAN.md and mockup/ are working papers
    loader: docsLoader({
      titles: titles(nav, Object.keys(LANGUAGES)),
      pattern: ["*.md", "!PLAN.md", "de/*.md"],
    }),
    schema: pageSchema,
  }),
};
