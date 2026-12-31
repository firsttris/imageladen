<div align="center">

<img src="docs/assets/icon.svg" alt="" width="96">

<h1>Imageladen</h1>

**Apps for Linux, from the people who make them.**

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/screenshot-discover-dark.png">
  <img src="docs/screenshot-discover.png" alt="Imageladen, Discover: the app of the week, a collection, the top charts and the recently updated apps" width="900">
</picture>

An app store for AppImages: find an app, read the project's own README, install it with one click. Imageladen puts
it in your start menu, keeps it up to date and takes you back to an older version in a second. Straight from the
projects' GitHub releases, for your user only, no root needed.

![Status: beta](https://img.shields.io/badge/Status-beta-orange)
[![CI](https://github.com/firsttris/imageladen/actions/workflows/ci.yml/badge.svg)](https://github.com/firsttris/imageladen/actions/workflows/ci.yml)
[![Release](https://img.shields.io/github/v/release/firsttris/imageladen?logo=github&label=release)](https://github.com/firsttris/imageladen/releases/latest)
[![License: GPL-3.0](https://img.shields.io/badge/License-GPL--3.0-blue)](LICENSE)
[![Demo](https://img.shields.io/badge/Demo-in%20the%20browser-2563eb)](https://firsttris.github.io/imageladen/)
[![Docs](https://img.shields.io/badge/Docs-firsttris.github.io-18181b?logo=astro&logoColor=white)](https://firsttris.github.io/imageladen/docs/)
![Linux x86_64 · aarch64](https://img.shields.io/badge/Linux-x86__64%20%C2%B7%20aarch64-fcc624?logo=linux&logoColor=black)

[Live demo](https://firsttris.github.io/imageladen/) •
[Why?](#why-imageladen) •
[Features](#features) •
[Install](#install) •
[FAQ](#faq) •
[Documentation](https://firsttris.github.io/imageladen/docs/) •
[Development](#development)

</div>

> [!NOTE]
> **Beta.** Imageladen is ready to try, and updates itself to every new release. Until 1.0, features and settings can
> still change. Something does not work? Please [open an issue](https://github.com/firsttris/imageladen/issues/new).

## Why Imageladen?

**AppImages are the simplest way to ship a Linux app: one file, straight from its makers, on any distribution.**
What they lack is everything around the file: finding them, a start menu entry, updates, a way back.

Imageladen adds that, without a new format, a runtime or a repository of its own. The app you install is the file its
project released on GitHub, checked against the SHA-256 digest GitHub publishes for it.

- **The README is the description**: no store texts written by someone else; what the project says about itself,
  with its own pictures as screenshots
- **Nothing to break**: an update puts the new version next to the running one; the previous version stays on disk, so
  going back takes a second
- **Your user, your files**: apps in `~/Applications`, no root, no daemon; a systemd user timer checks once a day
- **For people and agents**: everything the interface does works on the command line, with JSON and fixed exit codes

## Features

Short per area; the details are on the linked page of the [documentation](https://firsttris.github.io/imageladen/docs/).

| Area | What Imageladen does |
|---|---|
| 🔎 [Discover and search](https://firsttris.github.io/imageladen/docs/using.html#discover-and-search) | App of the week, collections, top charts, categories; a full-text search that runs on your machine |
| 📖 [Detail page](https://firsttris.github.io/imageladen/docs/using.html#the-detail-page) | The project's README with its pictures, stars, last release, license, and the newest 20 releases with their notes |
| ⬇️ [Install](https://firsttris.github.io/imageladen/docs/using.html#installing-and-opening) | One click: the right file for your architecture, checked against GitHub's SHA-256 digest where it has one, a start menu entry with the app's own icon and actions; downloads resume |
| 🔄 [Updates](https://firsttris.github.io/imageladen/docs/updates.html#update-modes) | Per app: install automatically, only notify, or leave alone; a daily check as a systemd user timer, with a desktop notification; only the changed parts are downloaded where the project publishes a `.zsync` file |
| ⏪ [Versions](https://firsttris.github.io/imageladen/docs/updates.html#switching-version-and-pinning) | The previous version stays on disk, the newest 20 releases are one click away, a pin keeps an app where it is |
| 🔗 [Add from GitHub](https://firsttris.github.io/imageladen/docs/using.html#add-from-github) | Paste or drop a repository link to install any project that releases an AppImage, also outside the catalog |
| 📂 [Adopt](https://firsttris.github.io/imageladen/docs/using.html#adopting-appimages-you-already-have) | AppImages already in `~/Applications`, `~/AppImages` (Gear Lever), `~/Downloads` or folders you add taken under management, with updates where the repository is known and recognised by their SHA-256, so nothing is managed twice; or double-click one, with Imageladen as the default for AppImage files |
| 🛡️ [Restrict an app](https://firsttris.github.io/imageladen/docs/using.html#restricting-an-app) | If you want: start an app with a home folder of its own, without access to your files except Downloads (needs bubblewrap) |
| 🧳 [Another computer](https://firsttris.github.io/imageladen/docs/settings.html#your-apps-on-another-computer) | Save the list of your apps as a file and load it on another computer, which installs the same ones with their update mode and pin |
| ⌨️ [Command line](https://firsttris.github.io/imageladen/docs/command-line.html) | `laden search`, `install`, `update`, `version`, `adopt` and more, `--json` for scripts and agents, `--dry-run`, never a prompt |

Also: [GitHub token](https://firsttris.github.io/imageladen/docs/settings.html#github-token) for 5,000 instead of 60 requests an hour,
[folders to scan](https://firsttris.github.io/imageladen/docs/settings.html#folders-to-scan), a [fallback](https://firsttris.github.io/imageladen/docs/troubleshooting.html#an-app-does-not-start) that
starts an app unpacked when FUSE is missing, the interface in English and German, and
[Imageladen updates itself](https://firsttris.github.io/imageladen/docs/updates.html#imageladen-updates-itself) like every app it installed, from a button in its sidebar, and restarts into the new version.

## Screenshots

<table>
  <tr>
    <td colspan="2"><a href="docs/screenshot-detail.png?raw=true"><picture><source media="(prefers-color-scheme: dark)" srcset="docs/screenshot-detail-dark.png"><img src="docs/screenshot-detail.png" alt="The detail page of Kapitän: the project's README with its pictures, and stars, last release and license beside it"></picture></a><br><sub><b>Detail page</b>: the project's README is the description</sub></td>
  </tr>
  <tr>
    <td width="50%"><a href="docs/screenshot-installed.png?raw=true"><picture><source media="(prefers-color-scheme: dark)" srcset="docs/screenshot-installed-dark.png"><img src="docs/screenshot-installed.png" alt="Installed apps, one of them with an update from v1.1.0 to v1.2.0"></picture></a><br><sub><b>Installed</b>: updates per app, open, switch version, remove</sub></td>
    <td width="50%"><a href="docs/screenshot-versions.png?raw=true"><picture><source media="(prefers-color-scheme: dark)" srcset="docs/screenshot-versions-dark.png"><img src="docs/screenshot-versions.png" alt="Switch version dialog with v1.2.0 and v1.1.0 and the option to stay on a version"></picture></a><br><sub><b>Versions</b>: back to the one that worked, or pin it</sub></td>
  </tr>
  <tr>
    <td width="50%"><a href="docs/screenshot-add-github.png?raw=true"><picture><source media="(prefers-color-scheme: dark)" srcset="docs/screenshot-add-github-dark.png"><img src="docs/screenshot-add-github.png" alt="Add from GitHub: a repository link, the newest release with its AppImages for x86_64 and aarch64"></picture></a><br><sub><b>Add from GitHub</b>: any project that releases an AppImage</sub></td>
    <td width="50%"><a href="docs/screenshot-settings.png?raw=true"><picture><source media="(prefers-color-scheme: dark)" srcset="docs/screenshot-settings-dark.png"><img src="docs/screenshot-settings.png" alt="Settings: GitHub token, update mode for new apps, folders to scan, notifications and the daily check"></picture></a><br><sub><b>Settings</b>: token, update mode, folders, daily check</sub></td>
  </tr>
</table>

## Imageladen and the alternatives

Imageladen is not the first tool around AppImages. What sets it apart is the store in front: a catalog to browse, the
project's README as the description, and versions you can go back to.

| | What it is | How Imageladen differs |
|---|---|---|
| [AppImageLauncher](https://github.com/TheAssassin/AppImageLauncher) | Integrates an AppImage into the system when you open it | Also finds the apps, and updates them from their GitHub releases |
| [Gear Lever](https://github.com/mijorus/gearlever) | A desktop app to integrate AppImages and update them from an address you give it | A catalog and the README in front; older versions and pins |
| [AM](https://github.com/ivan-hc/AM) | A command line manager with install scripts for thousands of apps | An interface besides the command line; installs the release file itself, per user only |
| [AppImageHub](https://appimage.github.io) | The catalog website of the AppImage project | Installs and updates what it lists; the catalog joins its list with AM's |
| Flathub, Snap Store | Stores for other package formats, with shared runtimes and sandboxing | Takes the file the project itself released, no extra runtime; no sandbox (yet) |

## Install

Imageladen is an AppImage itself and runs on any recent Linux desktop, x86_64 or aarch64.

1. Download `Imageladen-<version>-x86_64.AppImage` (or `-aarch64`) from the
   [newest release](https://github.com/firsttris/imageladen/releases/latest).
2. Make it executable: in the file manager under *Properties → Permissions*, or `chmod +x Imageladen-*.AppImage`.
3. Start it with a double click. The interface opens in a window of its own (with Chrome, Chromium, Edge or Brave),
   otherwise in your browser.

The first start moves it to `~/Applications/imageladen/` and adds a start menu entry, the command `laden` in
`~/.local/bin` and the daily update check. From then on Imageladen updates itself like any app it installed. Over SSH
or in a script, `./Imageladen-*.AppImage setup` does the same without the browser. Details in
[Install](https://firsttris.github.io/imageladen/docs/install.html).

**From an agent:** give Claude Code or another coding agent a shell and say: "Install Imageladen from
github.com/firsttris/imageladen and use `laden` to install Obsidian." The command line is made for that, and
[SKILL.md](SKILL.md) tells an agent how to use it; see [Command line and agents](https://firsttris.github.io/imageladen/docs/command-line.html).

## FAQ

<details>
<summary><b>Does Imageladen need root?</b></summary>

No. Everything goes to your home folder: the apps to `~/Applications`, start menu entries and icons to
`~/.local/share`, the daily check to a systemd user timer. Imageladen never asks for a password.
</details>

<details>
<summary><b>Where does the catalog come from?</b></summary>

From the lists of [AM](https://github.com/ivan-hc/AM) and [AppImageHub](https://github.com/AppImage/appimage.github.io),
checked against GitHub: only projects that release an AppImage there are in it, with their category, stars and last
release. It is rebuilt every night and published under GPL-3.0 with the docs, at
[catalog/catalog.json](https://firsttris.github.io/imageladen/catalog/catalog.json); its
[NOTICE](https://firsttris.github.io/imageladen/catalog/NOTICE) names every source and its license.
</details>

<details>
<summary><b>Is it safe to install apps this way?</b></summary>

As safe as the project you install: Imageladen takes the file its makers released on GitHub, checks it against the
SHA-256 digest GitHub shows for it, and never runs it as root. It does not review apps and does not sandbox them; an AppImage
can do what your user can do. The service behind the interface listens on `127.0.0.1` only and answers only your
window, through a key that changes with every start.
</details>

<details>
<summary><b>What about GitHub's rate limit?</b></summary>

Without a token GitHub allows 60 API requests an hour, enough for browsing and the daily check, as the newest release
of an app is read from its feed where possible. A token in the settings (or `IMAGELADEN_GITHUB_TOKEN`) raises that to
5,000.
</details>

<details>
<summary><b>An app does not start.</b></summary>

Most often FUSE 2 is missing (`sudo apt install libfuse2` on Ubuntu 22.04 and newer); Imageladen then offers to start
the app unpacked. More in [Troubleshooting](https://firsttris.github.io/imageladen/docs/troubleshooting.html).
</details>

<details>
<summary><b>How do I remove Imageladen?</b></summary>

Switch off the daily check in the settings, then `laden remove imageladen`. The apps it installed stay where they are
and keep working.
</details>

<details>
<summary><b>Is Imageladen built with AI?</b></summary>

Yes, largely with coding agents, but not unchecked: every change comes with tests, a fresh agent reviews it and reports
only what a failing test proves, and CI runs unit, integration and end-to-end tests and smoke-tests the real AppImage
updating itself.
</details>

## Documentation

Everything in detail, with search: **[firsttris.github.io/imageladen/docs](https://firsttris.github.io/imageladen/docs/)**. To get started
[Install](https://firsttris.github.io/imageladen/docs/install.html) and [Using Imageladen](https://firsttris.github.io/imageladen/docs/using.html), for the background
[Updates and versions](https://firsttris.github.io/imageladen/docs/updates.html), for agents [Command line and agents](https://firsttris.github.io/imageladen/docs/command-line.html). The plan behind
the project is in [docs/PLAN.md](docs/PLAN.md).

## Development

[![TypeScript](https://img.shields.io/badge/TypeScript-3178c6?logo=typescript&logoColor=white)](https://www.typescriptlang.org)
[![Bun](https://img.shields.io/badge/Bun-000000?logo=bun&logoColor=white)](https://bun.sh)
[![Hono](https://img.shields.io/badge/Hono-e36002?logo=hono&logoColor=white)](https://hono.dev)
[![React](https://img.shields.io/badge/React-149eca?logo=react&logoColor=white)](https://react.dev)
[![TanStack](https://img.shields.io/badge/TanStack-Router%20%7C%20Query-ff4154?logo=reactquery&logoColor=white)](https://tanstack.com/router)
[![SQLite](https://img.shields.io/badge/SQLite-Drizzle-003b57?logo=sqlite&logoColor=white)](https://orm.drizzle.team)

Requires [Bun](https://bun.sh) in the version from `packageManager` in `package.json`; Bun is runtime and package
manager at once.

```bash
bun install
bun run dev        # service on 127.0.0.1:47800 and the Vite dev server
```

Then open <http://localhost:5173/?token=dev>. Checks, the AppImage build and releases are described in
[Development](https://firsttris.github.io/imageladen/docs/development.html).

| Folder | Content |
|---|---|
| `src` | The interface: Vite, React, TanStack Router and Query, Tailwind, Paraglide for English and German |
| `server` | Service and command line in one binary (`laden`): the Hono API, SQLite with Drizzle, one folder per core module (catalog, github, assets, installer, updater, scanner, timer) |
| `shared` | The Zod schemas both sides use |
| `catalog` | The catalog build from AM and AppImageHub, checked against GitHub |
| `packaging` | Desktop entry, AppStream metadata and icon of the AppImage; `scripts/appimage.ts` builds it |
| `e2e` | Playwright against a fixture catalog and a mock of GitHub; also takes the screenshots |

## Contributing

Bugs and ideas are welcome as an [issue](https://github.com/firsttris/imageladen/issues/new). Code, comments, docs,
commits and pull requests are in English; the interface is in English and German (`messages/`). Before a pull
request, `bun run typecheck`, `bun run lint`, `bun run test` and `bun run e2e` must pass.

---

<div align="center">

⭐ **Like Imageladen?** A [star on GitHub](https://github.com/firsttris/imageladen) helps others find it.

[Report a bug](https://github.com/firsttris/imageladen/issues/new) &nbsp;·&nbsp; [Documentation](https://firsttris.github.io/imageladen/docs/) &nbsp;·&nbsp; [Releases](https://github.com/firsttris/imageladen/releases)

<sub>License: <a href="LICENSE">GPL-3.0</a> · © Tristan Teufel and contributors<br>
Changed versions you pass on must offer their source code under the GPL.<br>
The apps are made and published by their projects under their own licenses. Imageladen is not affiliated with the AppImage project, GitHub, AppImageLauncher, Gear Lever, AM, Flathub or the Snap Store.</sub>

</div>
