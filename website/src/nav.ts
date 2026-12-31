import type { Nav } from "@speicherstadt/docs";

/**
 * The sidebar: file without .md, then its English and German name, also the title of a page without its own `title:`.
 * A new page in docs/ is added here.
 */
export const nav: Nav = [
  ["index", "Home", "Start"],
  ["overview", "Overview", "Übersicht"],
  ["install", "Install", "Installieren"],
  ["using", "Using Imageladen", "Imageladen benutzen"],
  ["updates", "Updates and versions", "Updates und Versionen"],
  ["settings", "Settings", "Einstellungen"],
  ["command-line", "Command line and agents", "Kommandozeile und Agenten"],
  ["troubleshooting", "Troubleshooting", "Fehlersuche"],
  ["development", "Development", "Entwicklung"],
];
