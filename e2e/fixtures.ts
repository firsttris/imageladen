import { sampleCatalog } from "../server/catalog/testing.ts";
import { fakeAppImage, pngHeader, sha256Of } from "../server/installer/testing.ts";

/** What the e2e run serves: the sample catalog, an editorial page and a fake GitHub on its own port */
export const MOCK_GITHUB_PORT = 47898;
export const mockGithub = `http://127.0.0.1:${MOCK_GITHUB_PORT}`;
export const catalog = sampleCatalog;

export const featured = {
  appOfTheWeek: { id: "postbote", text: { en: "Mail without the cloud.", de: "Mail ohne Cloud." } },
  collections: [
    {
      id: "offline",
      title: { en: "Works offline", de: "Funktioniert offline" },
      text: { en: "Apps that need no account", de: "Apps ohne Konto" },
      apps: ["notizkiste", "kapitaen"],
    },
  ],
};

/** The README of seefahrt/kapitaen: a screenshot, a badge, a relative link and something unsafe */
export const kapitaenReadme = `# Kapitän

[![build](https://img.shields.io/badge/build-passing-green)](https://example.com)

Sea battle for two.

![Main window](docs/screenshot.png)

See the [manual](docs/manual.md).

<script>window.pwned = true</script>
<img src="x.png" onerror="window.pwned = true">
`;

/** A 1×1 PNG, enough for an image that loads */
export const PNG = Uint8Array.from(
  atob("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg=="),
  (char) => char.charCodeAt(0),
);

/** The AppImage the e2e run installs: answers --appimage-extract like the real runtime */
export const kapitaenAppImage = fakeAppImage({
  files: {
    "kapitaen.desktop":
      "[Desktop Entry]\nType=Application\nName=Kapitän\nExec=AppRun %U\nIcon=kapitaen\nCategories=Game;\n",
    "kapitaen.png": pngHeader(256),
  },
  links: { ".DirIcon": "kapitaen.png" },
});

const kapitaenRelease = (version: string, publishedAt: string, body: string) => ({
  tag_name: `v${version}`,
  name: `Kapitän ${version}`,
  published_at: publishedAt,
  prerelease: false,
  draft: false,
  body,
  html_url: `https://github.com/seefahrt/kapitaen/releases/tag/v${version}`,
  assets: [
    {
      name: `Kapitaen-${version}-x86_64.AppImage`,
      size: kapitaenAppImage.length,
      browser_download_url: `${mockGithub}/download/kapitaen/v${version}/Kapitaen-${version}-x86_64.AppImage`,
      digest: sha256Of(kapitaenAppImage),
    },
  ],
});

export const kapitaenReleases = [
  kapitaenRelease("1.2.0", "2026-12-18T10:00:00Z", "- Bigger ships\n- Fixed the [harbour](docs/harbour.md)"),
  kapitaenRelease("1.1.0", "2026-11-02T10:00:00Z", "- Smaller ships"),
];
