import type { Endpoints } from "./endpoints.ts";

/** Where a README lives, to resolve its relative links and images the way GitHub does */
export type ReadmeLocation = { repo: string; branch: string; path: string; endpoints: Endpoints };

const ABSOLUTE = /^https?:\/\//i;

/** github.com/<owner>/<repo>/blob|raw/<ref>/<path> shown as an image is the file itself */
function rawOfBlob(url: string, { endpoints }: ReadmeLocation): string | undefined {
  const web = endpoints.web.replace(/\/$/, "");
  const match = new RegExp(
    `^(?:https://github\\.com|${web.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")})/([^/]+)/([^/]+)/(?:blob|raw)/(.+?)(?:\\?raw=true)?$`,
  ).exec(url);
  return match ? `${endpoints.raw}/${match[1]}/${match[2]}/${match[3]}` : undefined;
}

const encodePath = (path: string) => path.split("/").map(encodeURIComponent).join("/");

/**
 * GitHub resolves a relative URL in a README against the file's page, `github.com/<repo>/blob/<branch>/<path>`,
 * so `../../releases` leads to the repository's releases. A leading slash means the repository root.
 */
function onGithub(url: string, { repo, branch, path, endpoints }: ReadmeLocation): string {
  const root = `${endpoints.web}/${repo}/blob/${encodePath(branch)}/`;
  return url.startsWith("/")
    ? new URL(url.replace(/^\/+/, ""), root).href
    : new URL(url, `${root}${encodePath(path)}`).href;
}

/**
 * The URL a link or image of the README points to. Relative images come from raw.githubusercontent.com,
 * relative links open the file on github.com. Other schemes than http(s), mailto and anchors are dropped.
 */
export function resolveReadmeUrl(
  url: string,
  kind: "link" | "image",
  location: ReadmeLocation,
): string | undefined {
  const trimmed = url.trim();
  if (trimmed === "") return undefined;
  if (trimmed.startsWith("//")) return `https:${trimmed}`;
  if (ABSOLUTE.test(trimmed)) return kind === "image" ? (rawOfBlob(trimmed, location) ?? trimmed) : trimmed;
  if (kind === "link" && (trimmed.startsWith("#") || /^mailto:/i.test(trimmed))) return trimmed;
  if (/^[a-z][a-z0-9+.-]*:/i.test(trimmed)) return undefined;
  const page = onGithub(trimmed, location);
  return kind === "image" ? (rawOfBlob(page, location) ?? page) : page.replace(/\/$/, "");
}

const BADGE_HOSTS =
  /(^|\.)(shields\.io|badgen\.net|badge\.fury\.io|travis-ci\.(org|com)|circleci\.com|codecov\.io|coveralls\.io|codacy\.com|snyk\.io|deepsource\.io|sonarcloud\.io|repology\.org|flathub\.org|snapcraft\.io|ko-fi\.com|buymeacoffee\.com|liberapay\.com|opencollective\.com|patreon\.com|paypal\.com|discord(app)?\.com|star-history\.com|contrib\.rocks|api\.star-history\.com|hosted\.weblate\.org|translate\.codeberg\.org|weblate\.org|github-readme-stats\.vercel\.app|forthebadge\.com|trendshift\.io|producthunt\.com|img\.youtube\.com)$/i;
const NOT_A_SCREENSHOT =
  /badge|shield|logo|icon|banner|sponsor|donat|kofi|ko-fi|paypal|patreon|liberapay|opencollective|discord|star-history|contributors|download|get-it|getit|flathub|snapcraft|appimage-?button|store|avatar|emoji|qr/i;

/** A file name with its escapes decoded; a stray "%" that is no escape leaves it as it is */
const decodeName = (name: string): string => {
  try {
    return decodeURIComponent(name);
  } catch {
    return name;
  }
};

/**
 * Whether an image of the README can go into the gallery: no SVG (badges, logos, diagrams), no badge services,
 * nothing named like a logo or button, nothing set smaller than 200 px.
 */
export function isGalleryImage(src: string, alt: string, width?: string, height?: string): boolean {
  const url = (() => {
    try {
      return new URL(src);
    } catch {
      return undefined;
    }
  })();
  if (!url) return false;
  if (/\.svg$/i.test(url.pathname) || url.pathname.includes("/workflows/")) return false;
  if (BADGE_HOSTS.test(url.hostname)) return false;
  if (NOT_A_SCREENSHOT.test(decodeName(url.pathname.split("/").pop() ?? "")) || NOT_A_SCREENSHOT.test(alt))
    return false;
  // Only a size in pixels (a bare number or "px") says the picture is small; a percentage scales with the page
  const tooSmall = (value?: string) =>
    value !== undefined && /^\s*\d+(\.\d+)?\s*(px)?\s*$/i.test(value) && Number.parseFloat(value) < 200;
  return !tooSmall(width) && !tooSmall(height);
}
