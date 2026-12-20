<div align="center">

<h1>Apps for Linux, from the people who make them.</h1>

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/screenshot-discover-dark.png">
  <img src="docs/screenshot-discover.png" alt="Imageladen, Discover: the app of the week, a collection, the top charts and the recently updated apps" width="900">
</picture>

**Imageladen is an app store for AppImages: find an app, read the project's own README, install it with one click.**

It puts the app in your start menu, keeps it up to date, takes you back to an older version in a second and cleans up
when you remove it. Straight from the projects' GitHub releases, for your user only, no root needed.

![Status: in development](https://img.shields.io/badge/Status-in%20development-orange)
[![CI](https://github.com/firsttris/imageladen/actions/workflows/ci.yml/badge.svg)](https://github.com/firsttris/imageladen/actions/workflows/ci.yml)
[![Release](https://img.shields.io/github/v/release/firsttris/imageladen?logo=github&label=release)](https://github.com/firsttris/imageladen/releases/latest)
[![License: GPL-3.0](https://img.shields.io/badge/License-GPL--3.0-blue)](LICENSE)
[![Docs](https://img.shields.io/badge/Docs-firsttris.github.io-18181b?logo=zensical&logoColor=white)](https://firsttris.github.io/imageladen/)

[Features](#features) •
[Install](#install) •
[Command line](#command-line) •
[FAQ](#faq) •
[Documentation](https://firsttris.github.io/imageladen/) •
[Development](#development)

</div>

## Features

- **The README is the description**: no store texts; the detail page shows the project's README, its pictures as
  screenshots, stars, the last release and the license
- **One click to install**: the AppImage goes to `~/Applications/<app>/`, with a start menu entry and its icon
- **Up to date without thinking about it**: a daily check per app installs updates, only tells you, or leaves the
  app alone; an update never replaces the running file
- **Back to the version that worked**: the previous version stays on disk, any older release is one click away, and
  a pin keeps an app on a version
- **Beyond the catalog**: paste a GitHub link to install any project that releases an AppImage, or take AppImages
  you already downloaded under management
- **A command line for agents**: `laden` does all the interface does, with `--json`, fixed exit codes and never a
  prompt
- **Only GitHub**: Imageladen talks to GitHub and its catalog, nothing else; no account, no tracking

## Screenshots

<table>
  <tr>
    <td><img src="docs/screenshot-detail.png" alt="The detail page with the project's README, its screenshots and the facts about the app"></td>
    <td><img src="docs/screenshot-installed.png" alt="Installed apps, one with an update"></td>
  </tr>
  <tr>
    <td><img src="docs/screenshot-versions.png" alt="Switching to another version, with the option to stay on it"></td>
    <td><img src="docs/screenshot-add-github.png" alt="Adding an app from a GitHub link"></td>
  </tr>
</table>

## Install

Imageladen is an AppImage itself and runs on any recent Linux desktop, x86_64 or aarch64.

1. Download `Imageladen-<version>-x86_64.AppImage` (or `-aarch64`) from the
   [newest release](https://github.com/firsttris/imageladen/releases/latest).
2. Make it executable (file manager → Properties → Permissions, or `chmod +x Imageladen-*.AppImage`).
3. Start it with a double click.

The first start moves it to `~/Applications/imageladen/`, adds a start menu entry, the command `laden` in
`~/.local/bin` and the daily update check. From then on Imageladen updates itself like any app it installed. More in
[Install](https://firsttris.github.io/imageladen/install.html).

## Command line

```bash
laden search <text> [--category <key>] [--sort popular|updated|name] [--limit n]
laden info <id|owner/repo>        # what the catalog knows about an app
laden readme <id|owner/repo>      # the project's README as text
laden releases <id|owner/repo>    # releases with their files
laden install <id|owner/repo|github-url> [--version v] [--asset name] [--dry-run]
laden list [--updates]            # installed apps; --updates checks and lists the updates
laden update [<id>] [--check] [--dry-run]   # installs updates, pinned apps left alone
laden version <id> <version> [--pin | --unpin]   # switches version, from disk when it is there
laden mode <id> <auto|notify|manual>   # what the daily update check does with an app
laden remove <id> [--dry-run]     # removes the files, the start menu entry and the icon
laden settings [set <key> <value> | unset github-token]
laden scan                        # AppImages on disk that are not managed yet
laden adopt <path> [--repo owner/repo] [--dry-run]   # takes one under management
laden open [<file.AppImage>] [--updates | --installed]   # opens the interface in the browser
laden setup                       # sets up the AppImage it runs from, without the browser
```

Every command takes `--json` (one JSON document on stdout) and `--help`. Exit codes: 0 success, 1 error, 2 wrong
usage, 3 not found, 4 ambiguous, 5 network or GitHub rate limit. More in
[Command line and agents](https://firsttris.github.io/imageladen/command-line.html).

## FAQ

**Does Imageladen need root?** No. Everything goes to your home folder: the apps to `~/Applications`, the entries and
icons to `~/.local/share`, the daily check to a systemd user timer.

**Where does the catalog come from?** From the lists of [AM](https://github.com/ivan-hc/AM) and
[appimage.github.io](https://github.com/AppImage/appimage.github.io), checked against GitHub: only projects that
release an AppImage there are in it.

**What about GitHub's rate limit?** Without a token GitHub allows 60 API requests an hour, enough for browsing and
the daily check. A token in the settings (or `IMAGELADEN_GITHUB_TOKEN`) raises that to 5,000.

**An app does not start.** Most often FUSE 2 is missing (`sudo apt install libfuse2` on Ubuntu 22.04 and newer);
Imageladen then offers to start it unpacked. See
[Troubleshooting](https://firsttris.github.io/imageladen/troubleshooting.html).

**How do I remove Imageladen?** Switch off the daily check in the settings, then `laden remove imageladen`. The apps
it installed stay where they are and keep working.

## Documentation

The documentation is at **[firsttris.github.io/imageladen](https://firsttris.github.io/imageladen/)**: install, using
Imageladen, updates and versions, settings, the command line and troubleshooting. Its sources are in [docs/](docs/),
built with [Zensical](https://zensical.org). The plan behind the project is in [docs/PLAN.md](docs/PLAN.md).

## Development

[![TypeScript](https://img.shields.io/badge/TypeScript-3178c6?logo=typescript&logoColor=white)](https://www.typescriptlang.org)
[![Bun](https://img.shields.io/badge/Bun-000000?logo=bun&logoColor=white)](https://bun.sh)
[![Hono](https://img.shields.io/badge/Hono-e36002?logo=hono&logoColor=white)](https://hono.dev)
[![React](https://img.shields.io/badge/React-149eca?logo=react&logoColor=white)](https://react.dev)
[![TanStack](https://img.shields.io/badge/TanStack-Router%20%7C%20Query-ff4154?logo=reactquery&logoColor=white)](https://tanstack.com/router)
[![SQLite](https://img.shields.io/badge/SQLite-Drizzle-003b57?logo=sqlite&logoColor=white)](https://orm.drizzle.team)

Requires [Bun](https://bun.sh) in the version from `packageManager` in `package.json`.

```bash
bun install
bun run dev        # service on 127.0.0.1:47800 and the Vite dev server
```

Then open <http://localhost:5173/?token=dev>. Checks, the AppImage build and the release are described in
[Development](https://firsttris.github.io/imageladen/development.html).

Imageladen is an international project: code, comments, documentation, commits, pull requests and issues are in
English. The interface is in English and German.

---

<div align="center">

<sub>License: <a href="LICENSE">GPL-3.0</a> · © Tristan Teufel and contributors<br>
Changed versions you pass on must offer their source code under the GPL; a commercial license without these obligations is available via <a href="https://teufel-it.de">teufel-it.de</a>.</sub>

</div>
