import { repoFromSite } from "./am.ts";

/**
 * An entry of AppImageHub (AppImage/appimage.github.io, `apps/<Name>.md`): YAML front matter with links, the
 * `.desktop` file, icons, screenshots and sometimes a license. Paths of icons and screenshots are relative to
 * https://appimage.github.io/database/.
 */
export type HubApp = {
  repo?: string;
  name?: string;
  desktopCategories: string[];
  icon?: string;
  screenshot?: string;
  license?: string;
};

export const HUB_DATABASE = "https://appimage.github.io/database/";

type FrontMatter = {
  links?: { type?: string; url?: string }[];
  icons?: string[];
  screenshots?: string[];
  license?: string;
  desktop?: { "Desktop Entry"?: { Name?: unknown; Categories?: unknown } };
};

const frontMatterOf = (markdown: string): FrontMatter | undefined => {
  const match = /^---\n([\s\S]*?)\n---/.exec(markdown);
  if (!match) return undefined;
  try {
    return (Bun.YAML.parse(match[1] ?? "") ?? undefined) as FrontMatter | undefined;
  } catch {
    return undefined;
  }
};

const githubLink = (links: FrontMatter["links"]): string | undefined =>
  links
    ?.flatMap((link) => (link.type === "GitHub" && link.url ? [repoFromSite(link.url)] : []))
    .find(Boolean);

export function parseHubEntry(markdown: string): HubApp | undefined {
  const data = frontMatterOf(markdown);
  if (!data) return undefined;
  const entry = data.desktop?.["Desktop Entry"];
  const categories = typeof entry?.Categories === "string" ? entry.Categories : "";
  const icon = data.icons?.[0];
  const screenshot = data.screenshots?.[0];
  return {
    repo: githubLink(data.links),
    name: typeof entry?.Name === "string" ? entry.Name : undefined,
    desktopCategories: categories.split(";").filter(Boolean),
    icon: icon ? HUB_DATABASE + icon : undefined,
    screenshot: screenshot ? HUB_DATABASE + screenshot : undefined,
    license: typeof data.license === "string" ? data.license : undefined,
  };
}
