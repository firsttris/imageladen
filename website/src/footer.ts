import type { Footer } from "@speicherstadt/docs";
import { REPO } from "./site.ts";

export const footer: Footer = {
  claim: { en: "An app store for AppImages on Linux.", de: "Ein App-Store für AppImages unter Linux." },
  columns: [
    {
      title: { en: "Project", de: "Projekt" },
      links: [{ label: { en: "Source code on GitHub", de: "Quellcode auf GitHub" }, href: REPO }],
    },
  ],
  // The old site's copyright line; it had no legal pages
  legal: {
    text: {
      en: "Imageladen is free software under the GPL-3.0. AppImages are made and published by their projects.",
      de: "Imageladen ist freie Software unter der GPL-3.0. AppImages werden von ihren Projekten gebaut und veröffentlicht.",
    },
    links: [],
  },
};
