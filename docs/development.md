---
description: >-
  Developing Imageladen: the stack (Bun, Hono, React, SQLite), running it locally, the checks, the AppImage
  build, screenshots and releases.
---

# Development

Imageladen is one TypeScript program on [Bun](https://bun.sh): a [Hono](https://hono.dev) service on
`127.0.0.1` with the interface as a Vite SPA (React, TanStack Router and Query, Tailwind), SQLite through
Drizzle, and the same core modules behind the command line. `bun build --compile` makes it one binary, which
goes into the AppImage. The plan with the architecture and every decision is
[docs/PLAN.md](https://github.com/firsttris/imageladen/blob/main/docs/PLAN.md); the code follows `CLAUDE.md`.

## Running it

```bash
bun install
bun run dev        # the service on 127.0.0.1:47800 and the Vite dev server
```

Then open <http://localhost:5173/?token=dev>. The catalog comes from `IMAGELADEN_CATALOG` (a path or URL to a
`catalog.json`); `bun catalog/build.ts --limit 200` builds one locally.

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

It needs [appimagetool](https://github.com/AppImage/appimagetool) (`APPIMAGETOOL`), optionally the type2
runtimes in `APPIMAGE_RUNTIME_DIR`, and `zsyncmake` for the `.zsync` files; CI fetches pinned versions
(`.github/actions/appimage-tools`). `scripts/appimage-smoke.ts` checks a build on a fresh `HOME`: it sets itself
up, then updates itself to a newer build.

`packaging/io.github.firsttris.imageladen.appdata.xml` is the AppStream metadata: the description, links and
screenshots that the [AppImage catalog](https://appimage.github.io) and software centers show. After a change, check
it with `appstreamcli validate --no-net` (`bun run test` does so where `appstreamcli` is installed).

## Screenshots and docs

The pictures in the README and on this site come from `bun run docs:screenshots`, taken against the test
service with made-up apps, whose icons and pictures are drawn as SVG in `e2e/showcase/`. After a change to the look, run **Actions → Update screenshots**. This site is
built from `docs/` in `website/` with
[Astro Starlight](https://starlight.astro.build) and [@speicherstadt/docs](https://github.com/Speicherstadt/bausteine):

```bash
cd website
bun install
bun run dev
bun run build && bun run check:dist   # what pull requests check
```

## Releases

**Actions → Bump version** raises the version in `package.json`, tags it and starts the release workflow, which
runs CI, builds both AppImages and publishes them as a GitHub release. Installed copies update themselves from
there.
