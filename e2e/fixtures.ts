import { sampleCatalog } from "../server/catalog/testing.ts";
import { fakeAppImage, pngHeader, sha256Of } from "../server/installer/testing.ts";

/** What the e2e run serves: the sample catalog, an editorial page and a fake GitHub on its own port */
export const MOCK_GITHUB_PORT = 47898;
export const mockGithub = `http://127.0.0.1:${MOCK_GITHUB_PORT}`;
export const catalog = sampleCatalog;

export const featured = {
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

/** A repository outside the catalog for "Add from GitHub" */
export const logbuchRepo = {
  full_name: "matrose/logbuch",
  description: "Notes at sea",
  stargazers_count: 1240,
  default_branch: "main",
};

/** Logbuch's AppImage: its own entry names the app "Logbuch", which wins over the repository's name `logbuch` */
export const logbuchAppImage = fakeAppImage({
  files: {
    "logbuch.desktop":
      "[Desktop Entry]\nType=Application\nName=Logbuch\nExec=AppRun %U\nCategories=Office;\n",
  },
});

export const logbuchReleases = [
  {
    tag_name: "v0.9.2",
    name: "Logbuch 0.9.2",
    published_at: "2026-12-14T10:00:00Z",
    prerelease: false,
    draft: false,
    body: "- First release",
    html_url: "https://github.com/matrose/logbuch/releases/tag/v0.9.2",
    assets: ["x86_64", "aarch64"].map((arch) => ({
      name: `Logbuch-0.9.2-${arch}.AppImage`,
      size: logbuchAppImage.length,
      browser_download_url: `${mockGithub}/download/logbuch/v0.9.2/Logbuch-0.9.2-${arch}.AppImage`,
      digest: sha256Of(logbuchAppImage),
    })),
  },
];

/**
 * A repository outside the catalog whose newest release has two AppImages for x86_64, named as
 * Eglantine-Community/Eglantine names them; the older release had one file under an older name, so nothing
 * tells which build the user wants
 */
export const EGLANTINE = "Eglantine-Community/Eglantine";

/** Eglantine's AppImage: its own entry names the app, as the recorded name comes from it */
export const eglantineAppImage = fakeAppImage({
  files: { "eglantine.desktop": "[Desktop Entry]\nType=Application\nName=Eglantine\nExec=AppRun %U\n" },
});

const eglantineAsset = (tag: string, name: string) => ({
  name,
  size: eglantineAppImage.length,
  browser_download_url: `${mockGithub}/download/eglantine/${tag}/${name}`,
  digest: sha256Of(eglantineAppImage),
});

const eglantineRelease = (tag: string, names: string[]) => ({
  tag_name: tag,
  name: `Eglantine ${tag}`,
  published_at: "2026-12-20T10:00:00Z",
  prerelease: false,
  draft: false,
  body: "",
  html_url: `https://github.com/${EGLANTINE}/releases/tag/${tag}`,
  assets: names.map((name) => eglantineAsset(tag, name)),
});

export const eglantineReleases = [
  eglantineRelease(
    "v1.2.0",
    ["linux-aarch64", "linux-x86_64-pgo", "linux-x86_64"].flatMap((build) => [
      `eglantine_v1.2.0_${build}.AppImage`,
      `eglantine_v1.2.0_${build}.AppImage.zsync`,
    ]),
  ),
  eglantineRelease("v1.1.0", ["eglantine-x86_64.AppImage"]),
];

/** An AppImage already in ~/Downloads when the e2e service starts, without a repository */
export const werkzeugAppImage = fakeAppImage({
  files: {
    "werkzeug.desktop":
      "[Desktop Entry]\nType=Application\nName=Werkzeug\nExec=AppRun\nIcon=werkzeug\nX-AppImage-Version=3.0\n",
    "werkzeug.png": pngHeader(64),
  },
});
