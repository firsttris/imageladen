# Notes for Claude

## Documentation

The plan is in `docs/PLAN.md`: architecture, modules, API, command line, the order of work and the
acceptance criteria per step. Read the parts that touch the change before starting. The mockup in
`docs/mockup/` is the layout and wording reference for the interface (its texts are the German
translation). Keep `docs/PLAN.md` current: a decision the plan leaves open, or a change to what it
says, is written into it in the same pull request. The "Open decisions" at its end are the user's.

The website is built from `docs/` by `website/`. Write as much as needed and as little as possible; the start page
and the overview exist in English and German (`docs/de/`) and change together. Every change to Markdown gets a review
with the skill `.agents/skills/docs-review`.

## Reference implementations

Base details on the sources, not on memory: the AppImage specification
(<https://github.com/AppImage/AppImageSpec>), the Desktop Entry Specification, the catalog sources
`ivan-hc/AM` and `AppImage/appimage.github.io`, and the GitHub REST and GraphQL docs. For the README
and the documentation site (`website/`, `@speicherstadt/docs` from `Speicherstadt/bausteine` on GitHub Pages):
`Speicherstadt/haben`. Clone them
shallowly (`git clone --depth 1`) into the scratchpad and name the source file in comments and
commit messages where it settles a detail.

## With every change

Update what the change affects, in the same pull request, and only that:

- the tests for what changed (Vitest next to the code, integration tests with a temporary `HOME`,
  Playwright in `e2e/`);
- a new page goes into `e2e/accessibility.spec.ts` (`checks pages` fails otherwise);
- `docs/PLAN.md` when a decision is made or changed;
- the README when a feature a user sees is added, changed or removed;
- the screenshots after a change to the look: **Actions → Update screenshots → Run workflow**, then
  look at the new pictures.

## Checks

Green before every push, then check CI:

```sh
bun run typecheck   # Paraglide compile, route tree, tsc --noEmit
bun run lint        # Biome and `checks` (file-size, pages, i18n, cycles, let)
bun run test        # Vitest on Bun
bun run e2e         # build and Playwright; locally PLAYWRIGHT_CHROMIUM_PATH=<chromium> if its browser is missing
bun run build:binary
```

`bun run checks` runs `checks` of firsttris/workflows from a shallow clone of the tag `v1` in
`.cache/workflows` (`scripts/checks.ts`), because the package could not be installed from the
session that set up the repository. Once `bun add -d github:firsttris/workflows#v1` works, take it
as a dependency and drop the script.

## Pull requests

- One feature per pull request; it carries only its own commits. The plan's steps get one pull
  request each.
- Before every push check whether the branch's pull request is still open. If it is merged, start
  again from the current `origin/main` and open a **new** pull request.
- Merge method: squash. Force-push: allowed with `--force-with-lease` on the own branch after a
  merge.

## Working rules

- Commands as root (`sudo`, `pkexec`) are run by the user; don't work around that.
- The user's running processes are not stopped; use other ports for tests (the service defaults to
  47800, the e2e run uses 47899).
- Language: everything in the repository is in English: code, comments, docs, commits, pull
  requests, command line output and error codes. The interface is in English (base) and German,
  through Paraglide (`messages/en.json`, `messages/de.json`); the German wording follows the mockup.
- The catalog is published on GitHub Pages under GPL-3.0-only (settled in the plan): it always carries
  its `LICENSE` and `NOTICE`, with every source and its license (`catalog/notice.ts`), and the
  interface names AM, AppImageHub and Portable Linux Apps where it shows the catalog.

## Code style

Technology choices follow `tech-stack.md` in firsttris/workflows, with two deviations:

1. **No Tauri.** Imageladen is a local service with its interface in the browser: it runs on Linux
   only, where Tauri needs WebKitGTK, which caused problems in other projects; nothing here depends
   on speed, so one language is enough; and the line "one binary with systemd units, when the app
   manages the host" from the Delivery section applies.
2. **No TanStack Start.** A Vite SPA with Hono instead: server rendering brings nothing to a local
   app, the service is standalone anyway because of the command line and the timer, and static
   files plus Hono compile to one binary with `bun build --compile` without detours. The stack file
   names Hono for a standalone API.

Clean Code, written functionally: clear names, small functions that do one thing, dependencies
passed in, no duplication or dead code, comments that say why; the ideas behind SOLID and the
design patterns are welcome as functions, data and closures, but not as classes, inheritance or
class hierarchies.

Functional, not object-oriented: pure functions that take data and return data, side effects at
the edges; function components and hooks, no classes; errors as values. A file does one thing:
split it past ~400 lines, a function past ~80. A refactor changes no behaviour.

## Project specifics

- Layout: `src/` the interface (Vite, React, TanStack Router file routes in `src/routes`),
  `server/` the service and command line (`server/main.ts` is the `laden` entry, `server/api` the
  Hono app, `server/db` Drizzle with SQLite, one folder per core module), `shared/` the Zod schemas
  both sides use, `catalog/` the catalog build, `e2e/` Playwright.
- The service binds to `127.0.0.1`, checks a per-start token (`Authorization: Bearer`, or `?token=`
  for Server-Sent Events; the start URL carries a code exchanged for it once) and the `Host` and `Origin` headers on every `/api` request.
- Data lives under `HOME` (`~/Applications`, `~/.local/share/imageladen`); tests set `HOME` to a
  temporary folder and never touch the real one.
- Migrations: change `server/db/schema.ts`, then `bun run db:generate` (drizzle-kit, then
  `scripts/migrations.ts` embeds them in `server/db/migrations.gen.ts`).
- The inlang project loads its message-format plugin from `node_modules`, not from a CDN, so the
  compile works offline.
