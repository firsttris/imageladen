---
description: >-
  Develop Imageladen: run it locally, check it, build the demo and the AppImage, take screenshots and release.
---

# Development

One TypeScript program on [Bun](https://bun.sh): a [Hono](https://hono.dev) service on `127.0.0.1`, a Vite SPA
(React, TanStack Router and Query, Tailwind), SQLite through Drizzle, and the same core modules behind the command
line. `bun build --compile` makes one binary for the AppImage.

Architecture and decisions are in [PLAN.md](https://github.com/firsttris/imageladen/blob/main/docs/PLAN.md), the
code style in `CLAUDE.md`.

## Running it

```bash
bun install
bun run dev        # the service on 127.0.0.1:47800 and the Vite dev server
```

Then open <http://localhost:5173/?token=dev>.

The published catalog is used unless `IMAGELADEN_CATALOG` names a `catalog.json` (path or URL). To build one, run
`bun catalog/build.ts --limit 200` with `GITHUB_TOKEN` set, or with `--offline`.

## Checks

```bash
bun run typecheck   # Paraglide compile, route tree, tsc --noEmit
bun run lint        # Biome and the shared checks
bun run test        # Vitest on Bun
bun run e2e         # build (with the demo) and Playwright
bun run build:binary
```

Tests never touch your `HOME`: they run against a temporary one, with GitHub replaced by a stand-in.

## The demo

```bash
bun run build:demo   # dist-demo/: the interface with its API in the page, for GitHub Pages
```

The demo reads the catalog from `catalog/` next to its `index.html` (or `VITE_DEMO_CATALOG`) and GitHub straight
from the browser. `bun e2e/demo-server.ts` serves the build with the test catalog on port 47897.

## The AppImage

```bash
bun run appimage   # dist-appimage/Imageladen-<version>-{x86_64,aarch64}.AppImage and .zsync
```

It needs [appimagetool](https://github.com/AppImage/appimagetool) (`APPIMAGETOOL`), `zsyncmake` for the `.zsync`
files and optionally the type2 runtimes (`APPIMAGE_RUNTIME_DIR`); CI pins the versions in
`.github/actions/appimage-tools`. `scripts/appimage-smoke.ts` checks on a fresh `HOME` that a build sets itself up
and updates itself.

`packaging/io.github.firsttris.imageladen.appdata.xml` is the AppStream metadata for the
[AppImage catalog](https://appimage.github.io) and software centers. After a change, check it with
`appstreamcli validate --no-net` (`bun run test` does so where `appstreamcli` is installed).

## Screenshots and docs

`bun run docs:screenshots` takes the pictures of the README and this site, with made-up apps drawn in
`e2e/showcase/`. After a change to the look, run **Actions → Update screenshots**.

The site is built from `docs/` in `website/` with [Astro Starlight](https://starlight.astro.build) and
[@speicherstadt/docs](https://github.com/Speicherstadt/bausteine):

```bash
cd website
bun install
bun run dev
bun run build && bun run typecheck && bun run check:dist   # what pull requests check
```

## Releases

**Actions → Bump version** raises the version in `package.json` and tags it. The release workflow then runs CI,
builds both AppImages and publishes them as a GitHub release, from which installed copies update.
