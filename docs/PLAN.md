# Imageladen: an app store for AppImages

Browse a catalog, read the project's GitHub README as the description, install with one click. The app creates the start menu entry, keeps everything up to date, can switch back to older versions and cleans up on removal.

Mockup: source files in [`docs/mockup/`](mockup/). The texts in the mockup are German; they show the German translation of the interface. All names, versions, star counts and sizes in it are sample data.

## Language

Imageladen is an international project. Everything in the repository is in English:

- code, identifiers and comments
- README, documentation and CLAUDE.md
- commits, pull requests and issues
- command line output and error codes

German exists only as a translation of the interface (`messages/de.json`), next to English as the base language.

## Name

- **Project and repository:** Imageladen (one word). This is the name on GitHub, in the README and in the docs.
- **In the app:** also Imageladen, in the start menu, the window title and the logo.
- **Command:** `laden`, because it is short and reads as a sentence (`laden install bruno`).
- **Technical names:** `imageladen` for the data directory, the database and the prefix of start menu entries.

The double meaning in German: "Laden" is a shop, and "laden" means to load.

## Goals and scope

**In the first version**
- Catalog with search and categories
- Detail page with README, screenshots from the README, releases
- Install, remove, start menu entry with icon
- Updates (automatic, manual, pinned), switch version
- "Add from GitHub" for apps outside the catalog
- Adopt AppImages that already exist on disk

**Deliberately not in the first version**
- Apps without a GitHub repository (about 325 AM entries with their own website or GitLab)
- Crawling GitHub for new AppImages
- Steam integration
- Added later: zsync delta updates ("Delta updates") and a per-app sandbox ("Restricted apps"), both 2026-12-24
- Architectures other than x86_64

## Architecture

A local service in TypeScript on Bun: a Hono server with a REST API that also serves the interface as a pre-built single-page app. It listens on `127.0.0.1` and does all the file system work. No Tauri, no Electron.

```
Browser (app mode)  ──REST/SSE──>  Bun service  ──>  ~/Applications, ~/.local/share
                                       │
                                       ├──>  catalog.json (built nightly)
                                       └──>  GitHub API (README, releases)
```

- **Start:** The `.desktop` entry starts the service and opens the interface in a window of its own: the app mode (`--app=…`) of an installed Chrome, Edge, Brave or Chromium, else of one of them as a Flatpak, otherwise a tab of the default browser (see "Settled after release 0.0.1").
- **Lifecycle:** The service exits after 10 minutes without an open interface and without a running download. A second start while it runs opens a window of that service (2026-12-25): `service.json` in the data folder (mode 600) holds its port, token, process id and version, and `laden open` gets a new start code from `POST /api/open`. When the running service is another version, or gives no answer within three seconds, a new one starts beside it (`server/running.ts`).
- **Background updates:** A systemd user timer calls `laden update` once a day.
- **Delivery:** `bun build --compile` produces one binary, packaged as an AppImage. The app manages and updates itself that way.
- **Security:** Bind to `127.0.0.1` only. A random token per start, checked on every request. The start URL carries a code that is exchanged for it once (`POST /api/start`, 2026-12-24), as the URL is an argument of the browser's process, which every user of the computer can read; only `laden serve` prints the token itself. Check the `Origin` header. Without this any web page could trigger installations.


## Stack

Follows `tech-stack.md` in `firsttris/workflows`, the preferred choice in each row unless noted below.

| Area | Choice |
|---|---|
| Language and runtime | TypeScript strict on Bun, one binary with `bun build --compile` |
| Server | Hono with a REST API, inputs through the Zod validator, progress through Server-Sent Events |
| Client access | typed Hono client (`hc`) in the interface, thin `queryOptions` for TanStack Query. No tRPC |
| Interface | single-page app with Vite: React, TanStack Router (file-based), TanStack Query. No server rendering |
| Long lists | TanStack Virtual for the catalog and search results (more than 10,000 entries) |
| Forms | plain controlled inputs |
| Components | shadcn/ui style: own components in the repository on Radix, variants with `class-variance-authority` |
| CSS | Tailwind CSS 4, design tokens as CSS variables, light and dark |
| Icons | `lucide-react` |
| Validation | Zod at every boundary: `catalog.json`, GitHub responses, settings, API inputs |
| Database | SQLite with Drizzle, migrations checked in and embedded in the binary |
| Localization | Paraglide JS (see "Localization") |
| Format and lint | Biome |
| Build | Vite |
| Tests | Vitest, Playwright in the official Playwright image with `bun --bun playwright test` |
| Package manager | Bun, `bun.lock` checked in |

### Deviations from the stack (go into CLAUDE.md with their reasons)

1. **No Tauri.** `tech-stack.md` names Tauri 2 for desktop apps. This project is a local service with its interface in the browser, because:
   - the app runs on Linux only, where Tauri needs WebKitGTK, which caused problems in other projects,
   - nothing here depends on speed, so one language is enough,
   - the line "one binary with systemd units, when the app manages the host" from the Delivery section applies.
2. **No TanStack Start.** `tech-stack.md` prefers TanStack Start. This is a Vite SPA with Hono, because server rendering brings nothing to a local app, the service is standalone anyway because of the command line and the timer, and static files plus Hono compile to one binary with `bun build --compile` without detours. The stack file names Hono for a standalone API.

Embedding the built interface (verified in step 1): `bun build --compile` embeds every file that the entry imports with `with { type: "file" }`. `scripts/binary-entry.ts` writes such an entry for all files of `dist/` and the catalog snapshot; the binary serves them with the right MIME types from any working directory. Passing the files as extra entrypoints does not work: Bun bundles the HTML and JavaScript instead of embedding them.

## Part 1: Catalog build

A scheduled GitHub Actions job that runs every night and publishes one `catalog.json` plus the icons. The app downloads only this file. The catalog is the index of what exists; the AppImages themselves stay with the projects on GitHub.

For now the build lives in the `catalog/` folder of this repository. It moves to a repository of its own (`imageladen-catalog`) once the nightly run is stable and other people maintain entries.

**Sources (checked on 2026-12-19)**

| Source | Provides | Size |
|---|---|---|
| `ivan-hc/AM`, `programs/x86_64-appimages` | name and description, one line per app: `◆ name : description` | 10,726 entries |
| `ivan-hc/AM`, `programs/x86_64/<name>` | GitHub repository as `SITE="owner/repo"` at the top of the script | 10,819 of 11,144 scripts |
| `AppImage/appimage.github.io`, `apps/*.md` | categories from the `.desktop` file, some screenshots and licenses | 5,480 entries, 5,283 with a category, 5,050 with a GitHub link |
| `Portable-Linux-Apps/Portable-Linux-Apps.github.io`, `icons/<name>.png` | one icon per AM entry, same name as in the AM list | 11,384 files |
| GitHub API | topics, stars, license, date of the latest release | per repository |

**Steps**
1. Parse the AM list and read `SITE` from each script. `SITE` comes in double or single quotes, sometimes as a full `github.com` URL; when it is a website, the `api.github.com/repos/<owner>/<repo>/releases` address the script downloads from names the repository. Skip entries without `owner/repo`.
2. Match against AppImageHub by repository and take its category.
3. For the rest, map the GitHub topics to categories through a mapping table (`catalog/categories.ts`), otherwise "other". Exception: AI topics win over AppImageHub, since the Desktop Menu Specification has no category for AI tools. Last resort before "other": words in the AM description (`categoryFromSummary`); without it 40 % of the rehearsal ended in "other", with it 21 % of a build without any GitHub data.
4. Add stars, license and latest release. Archived repositories are marked (`archived: true`); repositories that no longer exist and those without an `.AppImage` asset in their five most recent releases (pre-releases included, drafts not) are dropped.
5. Publish `catalog.json`, `featured.json`, `icons/`, `LICENSE` and `NOTICE` on GitHub Pages under `catalog/`, next to the docs (`pages.yml`, every night and after a change to the docs or the build; `catalog.yml` builds and checks, and rehearses on 500 entries in pull requests).

**Icons**
- In the catalog: from the icon folder of the AM catalog repository, resized during the build to 128 px WebP and shipped with the catalog as `icons/<id>.webp` (about 4.5 KB each, 52 MB for all; as PNG it was 143 MB). The interface shows them, also for installed apps from the catalog; the start menu uses the icon from the AppImage. Fallbacks in this order: icon from AppImageHub (5,265 entries have one), avatar of the GitHub project, a tile with the first letter.
- After installation: the real icon from the AppImage for the start menu. "Installed" and "Switch version" show the catalog's icon (2026-12-22, at the user's request; `src/components/installed-icon.tsx`), the same picture as on Discover; an app added from GitHub or adopted without a catalog entry keeps the letter tile there.

**Screenshots**
- First source: the images in the README, fetched at runtime (module `github`). Badges, logos and tiny images are filtered out. Settled in step 2: left out are SVGs, images from badge and donation services (shields.io, badgen, CI hosts, Ko-fi, Flathub badges and the like), files or alt texts named like a logo, icon, badge or button, and images set smaller than 200 px; at most 10 per app. Pictures that fail to load in the browser drop out of the gallery.
- Second source: AppImageHub, where 5,445 entries have a `screenshot.png`. The catalog build stores its address as `screenshot` in the entry. These images mostly show the window right after start and can be old, so they are a fallback only.
- If an app has nothing from either source, the detail page shows no gallery.
- The gallery (changed at the user's request, 2026-12-21): a single picture stands in the middle at up to 760 px; several form a row without a visible scroll bar that the arrow buttons scroll. A click shows a picture at the size of the window (`<dialog>`), with arrows and the arrow keys for the others; Escape, the close button or a click beside it closes it.
- The README fills the column beside the facts, but its pictures are no larger than on github.com (2026-12-21, at the user's request, replacing a column as narrow as GitHub's, which left half the page empty): the service works out the space each picture has in a README of about 830 px, GitHub's text width, with its share of table cells (`width` in percent or pixels, else an equal share of the row) and its own width in percent, and sets it as `max-width: min(100%, …)` (`server/github/picture-width.ts`). Cells keep `width`, `valign`, `colspan` and `rowspan`, as on GitHub. Tables whose columns GitHub sizes by their content are only approximated.
- Possible later: screenshot addresses from the AppStream data inside the AppImage (`usr/share/metainfo`), read after installation and fed back into the catalog.

**Manual corrections**
`overrides.json` next to the build, maintained by pull request. Per app it can override the category, repository, asset selection pattern, icon and screenshot, or block the entry. Without it wrong data from the sources cannot be fixed.

**Scale of the build**
Querying about 10,800 repositories one by one exceeds every limit. The build fetches repository data in batches through the GraphQL API (40 repositories per request as aliased fields, with the CI token) and refreshes per night only entries whose data is older than a week, oldest first. The data lives in `catalog/.cache/github.json`, kept between runs with `actions/cache`. A batch costs a few points; the build stops before the points run out and continues the next night. A pull request that touches the build rehearses on 500 entries. Measured on the rehearsal: about 1 GraphQL point per batch of 40 (the CI token has 5,000 per hour), 9 of 500 entries dropped for lack of an AppImage, 40 % of the entries in "other" (the topic table needs to grow).

Note: GitHub disables scheduled workflows after 60 days without repository activity. If the job only publishes to Pages and commits nothing, add a small commit per run (for example a timestamp).

**Categories (fixed list, stored as keys)**
`utilities`, `development`, `games`, `multimedia`, `office`, `internet`, `graphics`, `ai`, `science-education`, `system`, `other`

**Format of an entry**
```json
{
  "id": "bruno",
  "name": "Bruno",
  "summary": "Open-source API client …",
  "repo": "usebruno/bruno",
  "category": "development",
  "stars": 0,
  "license": "MIT",
  "lastRelease": "2026-12-16",
  "created": "2019-08-03",
  "defaultBranch": "main",
  "readmePath": "readme.md",
  "icon": "https://…"
}
```

**Editorial content:** `featured.json` next to the build holds the collections, maintained by pull request. Discover shows two of them, others every week (2026-12-23, at the user's request): the nightly build publishes only the two whose turn it is (`featuredOfWeek` in `catalog/entries.ts`), going through the list in order, so each comes up once before the first comes again. The build chooses and not the app, as versions already installed show every collection that is published. Its summary lists the apps of collections that are not in the catalog (`missingInCollections`). The "app of the week" picks itself (2026-12-21, at the user's request: nothing to keep up by hand; `server/catalog/week.ts`): the service chooses each ISO week among the apps with a screenshot in the catalog, at least 1,000 stars and a release in the 90 days before the week's Monday, not archived, and falls back to the 50 with the most stars when none fits. The choice is the candidate with the highest hash of week and id (rendezvous hashing), so it is the same all week and on every computer, nothing is stored, and a catalog update midweek changes it only when the chosen app itself leaves. Its text is the catalog's sentence; an `appOfTheWeek` in older catalogs is ignored. The top charts sort by stars. `created` (when the repository was made, from GraphQL `createdAt`, since 2026-12-21) feeds two more sorts: "New" (newest repositories first) and "Trending" (stars per day of age plus 30, among apps released in the last 60 days, then the rest by the same measure). Cached repository data without `createdAt` counts as stale, so the next nightly builds fetch it.

**Paths in the catalog:** `icon` and `screenshot` are either absolute URLs or relative to `catalog.json` (`icons/bruno.webp`), so the hosting can be decided later. The service resolves them: against a remote catalog to absolute URLs, against a local file through its route `/catalog-files/`.

**Where the app gets the catalog:** `IMAGELADEN_CATALOG` (path or URL), later the setting `catalogUrl`, then `DEFAULT_CATALOG_URL` in `server/catalog/source.ts` (the catalog on GitHub Pages), and last the snapshot embedded in the binary. A remote catalog is checked every six hours with its ETag and kept in the database, of which only the entries that changed are written; the service answers from what it has and fetches the newer one behind that, then tells the open windows (event `catalog`), while the command line waits up to five seconds for the server's answer, and then for the catalog (2026-12-25). A check that fails (no network, or no answer within 20 seconds) is tried again after ten minutes, not on every request, while the snapshot or an earlier download is used; `featured.json` is read from next to it.

**Measured (2026-12-20, local build without GitHub data)**
- AM: 10,898 entries in `x86_64-appimages`, 10,660 with a GitHub repository (10,570 different repositories; several AM entries share one, such as `0ad` and `0ad-prerelease`).
- Matching AM against AppImageHub by repository: 4,125 hits (39 %), 3,740 of them with a category.
- Icons: all 10,660 entries have one in the AM icon folder.
- A full build without GitHub takes about 40 seconds; the sources need about 360 MB (the icon repository alone 272 MB).
- First full build with GitHub data (CI, 2026-12-20): **10,396 entries**, all with repository, category and icon; 258 dropped for lack of an AppImage in the recent releases, 6 because the repository is gone; 283 archived; 4,010 with an AppImageHub screenshot. 10,074 repositories in about 20 minutes, about 830 GraphQL points of 5,000. `laden search api --json`: 202 hits. 4,143 entries (40 %) were in "other" before the description fallback below.

**Open**
- Settled 2026-12-20: the sources' licenses are those of their LICENSE files: AM and Portable Linux Apps (the icons) GPL-3.0, AppImageHub MIT, which invites app stores to use its data. The catalog is therefore published under **GPL-3.0-only**, like Imageladen: `catalog.json` carries `license` and `sources` (each with its license and the commit it was built from), `LICENSE` is the GPL text from AM, and `NOTICE` names every source and keeps AppImageHub's MIT notice (`catalog/notice.ts`). Its source code is `catalog/` with those commits. App names, descriptions, screenshots and logos stay their projects'; the NOTICE and the README say so, and Discover names AM, AppImageHub and Portable Linux Apps below the lists. `catalog/verify.ts` refuses a catalog without license, sources, `LICENSE` and `NOTICE`.

## Part 2: Core modules

All testable without the interface.

| Module | Job |
|---|---|
| `catalog` | load and cache `catalog.json`, search, categories, sorting |
| `github` | README, releases, repository info. Cache in SQLite with ETag. Optional token. Rewrite relative image links to `raw.githubusercontent.com`. Collect images for the gallery, filter out badges and tiny images |
| `assets` | pick the matching `.AppImage` from a release: architecture, no pre-releases, no `.zsync` files. Return all candidates when ambiguous |
| `installer` | download with progress and resume, checksum where offered, `chmod +x`, read `.desktop` and icon out of the image, write the start menu entry. Removal deletes the file, the entry and the icon |
| `registry` | installed apps: source, version, mode, paths |
| `updater` | compare with releases, apply an update, switch version, clean up old versions |
| `scanner` | find existing AppImages in `~/Downloads` and `~/Applications`, read the embedded update information, match a repository |

**Settled in step 3**
- `assets`: a file counts when its name ends in `.AppImage` (any case); `.zsync`, signatures and checksum files do not. Architecture spellings matched as whole words: x86_64 (`x86_64`, `x86-64`, `amd64`, `x64`, `linux64`), aarch64 (`aarch64`, `arm64`, `armv8`), armhf, i686 (`x86` alone). Files naming this machine's architecture win; a name without any architecture counts as the x86_64 build. More than one candidate is `ambiguous_asset` with the list; `assetPattern` from `overrides.json` or `--asset` settles it. The release is the newest that is no pre-release and has an AppImage for this machine (or is ambiguous); `--version` takes a tag with or without `v`. Tested against real "List releases" answers of 24 projects (`server/assets/fixtures/releases.json`, fetched 2026-12-20).
- Installing: download to `<version>.AppImage.part`, resumed with `Range` when a part is there (a range the server refuses with 416 starts the download over); SHA-256 checked against the asset's `digest` where GitHub offers one (a mismatch deletes the file); then `chmod 755`. The `.desktop` file and the icon are read from the SquashFS image behind the program without running it (2026-12-24, `server/appimage`: gzip and zstd with what Bun brings, xz through the `xz` program), so an app first runs when the user opens it. Only an image that cannot be read this way (type 1, DwarFS, lzo or lz4, no `xz` installed) falls back to the AppImage's own `--appimage-extract <pattern>`, run in a temporary folder with a clean environment and a timeout, only for `*.desktop`, `usr/share/icons/hicolor/*/apps/<Icon>.*`, `<Icon>.*`, `.DirIcon` and `<desktop file name>.*`. The runtime matches with `fnmatch(…, FNM_FILE_NAME | FNM_LEADING_DIR)` (`AppImage/type2-runtime`, `runtime.c`), so `*` does not cross a `/`, and it extracts a link without its target: links in the root are followed by extracting their targets hop by hop (settled 2026-12-21, after linuxdeploy's desktop file linked into `usr/share/applications` left the Epic Games Launcher and ES-DE without entry and icon); a link with an absolute target or one leaving the image is ignored. The largest theme icon wins, SVG first; then `<Icon>.svg|png` in the root, then `.DirIcon`, then a picture in the root named like the desktop file. When nothing can be extracted (type 1, broken file) a minimal entry is written.
- The start menu entry is the app's own with `Exec` (quoted as the Desktop Entry Specification asks) and `TryExec` pointing to the installed file, the arguments and actions kept, `Icon=imageladen-<id>`, `DBusActivatable` dropped, `X-AppImage-Version` and `X-Imageladen-Id` added, and `Categories` from the catalog when the app has none. Entries are checked with `desktop-file-validate` in the tests (CI installs desktop-file-utils).
- Versions are stored as `~/Applications/<id>/<tag>.AppImage` (characters outside `A-Za-z0-9._+@-` replaced by `_`). Settled 2026-12-21: a tag with a prefix before its version names the file by the version (`windows-v3.3.0` → `v3.3.0.AppImage`), unless another version of the app already holds that file (`linux-v3.3.0` next to it), which keeps the whole tag, and when that is taken too (`v3.3.0` after `linux-v3.3.0` took `v3.3.0.AppImage`) the whole tag and a number (`v3.3.0_2.AppImage`); a tag without a dotted version (`build-731-0d1788a`, `UNKNOWN`) stays as it is (`shared/tag.ts`, `displayVersion`). The interface shows versions the same way; the tag stays the version's identity: it is what `installed_versions.version`, `activeVersion` and `latestVersion` store, what is compared with the releases and what the command line takes and prints. Files already on disk keep their names, as the registry stores each file's path.
- The name an app is recorded with (settled 2026-12-21): `Name=` of the AppImage's own desktop entry (the `.desktop` file in the root of the image, as the AppImage specification places it, read when the start menu entry is written), else the catalog's name, else the repository's name as written on GitHub, else one made from the file name, with roman numerals in capitals and joining words (`of`, `the`, `and` …) in lower case after the first word (`God of War III Remastered`; `server/installer/name.ts`). The first install or adopt picks it; an app already recorded keeps its name through updates, switches and reinstalls. Apps recorded before this keep their names too: there is no migration, as a name is not data Imageladen relies on and the user may know the app by it; removing and adopting or installing again picks the new name. Installing a version that is already there changes nothing. An app outside the catalog gets its repository name as `<id>`, or `<owner>-<repo>` (lower case) when that name is a catalog id or an installed app of another repository.
- The lock is `~/.local/share/imageladen/locks/<id>.lock` with the process id; a lock whose process is gone is taken over. A second change of the same app ends with `busy`.
- Installs in the service run as background jobs; `GET /api/events` sends their progress (`download`, `setup`, `done`, `error`), `GET /api/jobs` the current state, `DELETE /api/jobs/:app` cancels. `POST /api/installed/:id/open` starts the active version detached, without the `IMAGELADEN_*` variables.
- `POST /api/installed` and `POST /api/installed/:id/update` look up the release on GitHub before they start the job and answer, so the interface shows its own wait from the click on (2026-12-21, at the user's request: "you click Update, at first nothing happens, and then suddenly it updates"; `src/lib/job-start.ts`): the button turns busy with a spinner and the status line says "Looking up the release …" or "Looking for the newest version …" until the app's first progress event arrives; a refusal shows at once in its place, a job's error in the Installed row too. A switch and "Update all" start their jobs before looking anything up, so their first event comes at once.
- Tests replace the AppImage with a shell script that answers `--appimage-extract <pattern>` like the runtime (`server/installer/testing.ts`), since a real one needs FUSE or a built runtime. The reader of the image is tested against images made by `mksquashfs` (`server/appimage/fixtures`).

**Settled in step 4**
- "Previous version" is the one made active last before the current one (`installed_versions.activated_at`, set on install and on every switch). After an update or a switch, cleanup deletes every version that is neither active, previous nor pinned.
- An app holds at most one pin, on a version. `laden version <id> <v> --pin` pins `v`, `--unpin` takes the pin away; switching without either keeps a pinned app pinned, to the version it switched to. A pinned app gets no update: `laden update <id>` ends with `pinned`, `laden update` and "Update all" leave it out; the interface still shows the newer version ("pinned, newer version … available").
- Switching to a version on disk needs no network: the entry and icon are written again from that file. A version no longer on disk is downloaded again like an install of that version. Installing a version that is on disk but not active makes it active.
- "Newer" goes by the order of the releases GitHub lists (newest first), not by parsing versions: an active version missing from the list counts as older, an active pre-release newer than the newest stable release is not downgraded. Where GitHub's order says nothing (2027-01-01: every release of `RPCS3/rpcs3-binaries-linux` tags the same commit, so they come sorted by tag name, and an update installed a build from 2021), `releases/latest` is asked too and the list sorted by date; a feed in such an order is not used.
- When a newer release offers several AppImages for this machine, the name of the installed file with its version taken out settles which one (in place of `--asset`); see "Choosing among several files" below.
- The update check asks for six apps at a time (2026-12-24), as one after the other took 17 seconds for 14 apps.
- The update check stores the newest version found and when it ran (`installed_apps.latest_version`, `checked_at`). An install or a switch that downloads stores the same from the release list it used, so a version newer than the last check's answer is not offered an "update" to that older one. The interface checks when the Installed page opens; the service answers from the stored check when it is younger than a day, the "Check for updates" button forces a new one. `laden list --updates` and `laden update --check` always check.
- The update mode decides only what the daily timer (step 6) does: `auto` installs, `notify` tells, `manual` does nothing. `laden mode <id> <auto|notify|manual>` sets it on the command line.
- API additions: `POST /api/updates/check {force?}` (the statuses), `POST /api/updates` (starts a job for every pending update). `POST /api/installed/:id/version` answers 200 at once for a version on disk and 202 with a job for one it downloads; `POST /api/installed/:id/update` answers 200 with `version: null` when the app is up to date. New error codes: `pinned`, `version_not_on_disk`.

**Settled in step 5**
- "Add from GitHub" (`POST /api/sources/github/preview`) costs two API requests, the repository (stars, description, default branch) and its releases; the README check reads raw.githubusercontent.com. A repository in the catalog is answered from the catalog without a request, and the dialog leads to its page. Installing takes the file chosen in the dialog (`asset`), so the dialog settles what `ambiguous_asset` would otherwise ask.
- An installed app added from GitHub has no detail page; its name links to the repository, and README and releases (`/api/apps/:id/readme`, `/releases`, used by "Switch version") resolve its id through the registry.
- The scanner reads only bytes, it never runs a file: the update information from the ELF section `.upd_info` (type 2) or offset 33651 (type 1), as the AppImage specification places it (`AppImage/AppImageSpec`, `draft.md`, "Update information"). Only `gh-releases-zsync|owner|repo|…` names a repository. Without one, the catalog app whose id the file name starts with (the words before the version or the architecture) gives it. The version is the first dotted number standing on its own in the file name.
- Scanned: `~/Downloads` (top level) and `~/Applications` (one folder deep), files ending in `.AppImage`, minus the files of installed apps.
- Adopting moves the file to `~/Applications/<id>/<version>.AppImage` (copy and delete across file systems) and sets it up like an install, with its SHA-256 as digest. The id is the catalog id, else the repository's id as for "Add from GitHub", else the file name's words. The name follows the order above. A file name without a version takes `X-AppImage-Version` from the AppImage's own entry, else `unknown`, which the next update check replaces. Without a repository the app is `source: local`: never checked, never updated, switching only between versions on disk.
- The API adopts only a file the scan lists (`not_scanned` otherwise), so the interface cannot make the service move and run any file; `laden adopt <path>` takes any path. New error codes: `not_appimage`, `already_installed`, `not_scanned`.
- A file the kernel cannot run (`ENOEXEC`, a broken AppImage) no longer throws during extraction; it gets the minimal entry.

**Recognising an AppImage by its digest** (2026-12-21, after a real case: God of War III adopted from Gear Lever's folder as a local app with the version `unknown`, then FelipePrado0/SpartanPort added from GitHub as a second app; its file had the digest of `gow3-x86_64.AppImage` in `windows-v2.4.1`, while later releases name it `spartanport-x86_64.AppImage`)
- Files are matched by SHA-256 only, never by name: GitHub's `assets[].digest` (`sha256:<hex>`) against the digest each installed version carries (`server/installer/recognise.ts`).
- Installing a repository (Add from GitHub, `laden install`, a catalog app) that no installed app has yet compares the digests of its releases with those of the apps adopted without a repository. On a match no second app is made: the local app gets the repository and source, the matching version is renamed to the release's tag (its file stays where it is), and the release chosen for the install follows as an update of that app, which keeps the previous version on disk. When the repository is a catalog app, the local app takes the catalog id (its entry and icon are written again under it), as the detail page and the update check look a catalog app up by its id; otherwise it keeps its id and name. `laden install` reports it in its text and as `recognised` in its JSON (and in `--dry-run`), `POST /api/installed` as `recognised: {name, version}`, which the interface shows.
- Adopting with a repository (from the update information, the catalog or `--repo`) takes the version from the release whose file has the same digest, before the version in the file name, which is a guess; `--version` still wins.
- GitHub requests stay bounded: the search reads the releases page the install flow fetched (or, for adopting, one "List releases" request), then further pages of 20 only while a page is full and nothing matched, three pages at most, each through the ETag cache. Without a local app with a digest it asks nothing. The Atom feed lists no files and so recognises nothing.
- Paths are compared with their links resolved (`canonical`, 2026-12-21, at the user's request): on Fedora Atomic and the other image-based systems `/home` is a link to `/var/home`, and HOME, the stored scan folders and a file the file manager passes may name either. The scan lists a file once however many folders lead to it, and leaves out every file an installed app holds under any of its names; a file opened with Imageladen counts the same way.
- An AppImage whose digest equals an installed version's (the same file under another name, as Gear Lever's folder held for Eglantine and God of War III) is not adopted: `adopt` ends with the new error code `duplicate` (`{app, name, version, path}`, 409, exit code 1) before the file is moved, so it stays where it is and nothing is deleted; the user removes it. Two copies in one review are adopted one after the other, so the second is the duplicate of the first. The scan marks such files (`duplicate: {app, name, version}`), reading only files whose size equals an installed version's, and the interface lists them without an adopt button and does not count them as ones to adopt. When the scan lists only such files and incomplete ones, "Installed" says how many cannot be adopted and opens the same list ("Show files").
- Not merged: a repository already installed as its own app next to a recognised local one (the user's `spartanport` next to God of War III) stays two apps; removing one is the user's choice.

**Settled in step 6**
- Settings, stored per key as JSON in the `settings` table and validated on reading (a value that no longer fits falls back to its default): `githubToken` (never sent back; the API and `laden settings` say only whether one is set and whether `IMAGELADEN_GITHUB_TOKEN` overrides it), `defaultMode` (the update mode of a newly installed or adopted app, `auto` by default), `scanFolders` (absolute paths scanned at the top level besides `~/Applications`, `~/AppImages` (where Gear Lever keeps them) and `~/Downloads` by default since 2026-12-21, at most 20; the settings page lists them with a button to remove each and a field that takes `~/…`, and "Installed" says where the scan looked, with a link to them), `installFolder` (where new apps go, each in `<folder>/<id>`, `~/Applications` by default; an installed app keeps the folder it has, also for updates and other versions, and Imageladen itself stays in `~/Applications/imageladen`; the scan looks one folder deep into it as into `~/Applications`; 2026-12-21, at the user's request) and `notifications` (on by default). `dailyCheck` is no stored value but whether the timer's units exist. `GET`/`PUT /api/settings`; `laden settings [set <key> <value> | unset github-token]` with the keys `github-token`, `default-mode`, `scan-folders` (separated by `:`, a leading `~` in each part is the home folder, as the shell expands only the first), `install-folder`, `notifications` and `daily-check` (`on`/`off`).
- GitHub's device flow is postponed: it needs an OAuth app registered for Imageladen, which is the maintainer's decision. Until then the settings page takes a token pasted by hand.
- The service unit does not wait for the network, as `network-online.target` belongs to the system's manager and a user unit cannot see it (2026-12-25): a check that reaches nothing ends with exit code 5, and `Restart=on-failure` with `RestartSec=10min` tries again, six times in three hours at most (`RestartPreventExitStatus` keeps every other failure for the next day). Each notification is sent once in twelve hours, so a repeated run is silent about what it said before. The service and the daily run write units of earlier versions again (`renewTimer`).
- "Update all" and an imported list run three downloads at a time; the others wait and can be cancelled meanwhile (2026-12-25, `queued` in `server/jobs.ts`).
- The timer is a systemd **user** unit pair, `imageladen-update.timer` (`OnCalendar=daily`, `Persistent=true`, `RandomizedDelaySec=1h`) and `imageladen-update.service` (`Type=oneshot`), in `$XDG_CONFIG_HOME/systemd/user`. `ExecStart` runs the program itself: the AppImage it runs from (`$APPIMAGE`, taken only when the program runs inside `$APPDIR`, as the runtime passes both on to every child, a terminal AppImage's included), else the compiled binary, else Bun with the entry script, each argument quoted for systemd (`%` and `$` doubled). The timer is enabled first (`systemctl --user enable`, which only links files and so works without a running user manager), then started; when starting fails (no user manager, as over SSH or in a container) it is set up and runs from the next login, and the answer says so. Without `systemctl`, or when it refuses to enable, the units are removed again and the error is `timer_failed`. Step 7 turns it on at the first start.
- `laden update --scheduled` is what the timer runs: every app is checked, `auto` apps are updated, `notify` apps are named in a notification, `manual` apps are left alone, pinned apps never update. One `notify-send` per kind (updated, available, failed), unless notifications are off. The texts are the interface's own (`messages/*.json`, read directly because Paraglide's compiled messages exist only in the Vite build), in German when `LC_ALL`, `LC_MESSAGES` or `LANG` says so.
- Opening an app (`POST /api/installed/:id/open {extractAndRun?}`) watches its first two seconds: its output goes to `~/.local/share/imageladen/logs/<id>.log`, and an exit with a FUSE message in that output (`libfuse.so.2`, `AppImages require FUSE`, `fusermount`, `fuse: device not found`) is `fuse_missing`, any other non-zero exit `open_failed`. After `fuse_missing` the interface offers "Start unpacked", which passes `--appimage-extract-and-run`.
- A download remembers its URL next to the part (`<file>.part.from`); a part from another URL is discarded instead of resumed, which a missing digest would otherwise not catch. A connection without a byte for 30 seconds is ended, and a download that broke off goes on by itself up to five times as long as each try brings something; a part that is complete already is only checked. Whether the disk has room is asked before the first byte, and a disk that fills up all the same loses the part again (`disk_full`). Parts of ours (those with a `.part.from`) nobody went on with for a week are deleted at the service's start and with the daily check (2026-12-25, `server/installer/parts.ts`).
- An update that fails halfway changes nothing (2026-12-25): entry, icon and launcher are written beside and renamed, a second link keeps the old ones meanwhile (it needs no space, so going back works on a full disk), an old icon goes after the record, and what was there is put back when the record cannot be written; the new file is deleted, an adopted one goes back to where it was. A file in an app's folder that no record names is never replaced: the version gets the next free name (`versionPath`), unless the file is the very asset, left by an install that was killed.
- A lock names its process by number, start time and boot, as a number alone soon belongs to another process (2026-12-25). Versions up to 0.0.14 cannot read it and take such a lock over after ten seconds, which matters only while a service of theirs still runs beside a newer command line. A stale lock is renamed aside before it is taken over, so two processes that both found it stale cannot remove each other's new lock. A lock without a process id yet (created, the pid not yet written) counts as held for ten seconds, then as stale.
- Installing another version of a pinned app moves the pin to it, as switching does.
- A body that is no JSON at all answers `invalid_input` like one that does not fit its schema; a POST without a body (and without `Content-Type`) counts as `{}`.
- Every error code has a text in English and German, or is listed in `genericErrors` (codes that mean a bug or a misused API and show "Something went wrong"); `shared/messages.test.ts` holds both languages to the same keys and placeholders. New error codes: `fuse_missing`, `open_failed`, `timer_failed`, and `folder_unavailable` (`{folder}`) when the folder of an app in the install folder cannot be created.
- A GitHub link opens "Add from GitHub" when it arrives in the search at once (pasted or dropped); one typed key by key waits for Enter.

**Layout on disk**
```
~/Applications/<id>/<version>.AppImage
~/.local/share/applications/imageladen-<id>.desktop
~/.local/share/icons/hicolor/…/imageladen-<id>.png
~/.local/share/imageladen/imageladen.db
```

The start menu entry points to the active version. Switching version means changing `Exec` in the entry.

The database is readable for the user only (mode 600, 2026-12-24), as it holds the GitHub token. A write waits up to five seconds for another process, as the service, the command line and the daily check share it (`server/db/client.ts`).

GitHub's answers in the database are dropped a month after they were last asked for, at most 1,000 stay, and an app's log of more than 1 MB keeps its last 128 KB; the service does this at its start and the daily check on its run (2026-12-24, `server/housekeeping.ts`).

**Rule for old versions:** the current and the previous version stay on disk, pinned ones always. Older ones are downloaded again when needed. "Installed" shows what each app takes and how much of it earlier versions do; "Delete earlier versions" in the row's menu, or `laden clean`, deletes the previous one too (2026-12-24), as it can be downloaded again. Apps without a repository keep theirs.

**Error cases, each with its own message**
- GitHub rate limit reached (hint at the token in the settings)
- No matching asset for this architecture
- Download interrupted (the partial file is kept, "Try again")
- Checksum mismatch (the file is discarded)
- AppImage does not start because libfuse2 is missing (hint, offer to start with `--appimage-extract-and-run`)
- Disk full

## Handling the GitHub rate limit

Without a token the GitHub API allows 60 requests per hour. A detail page may therefore cost at most one API request.

- **Repository data** (stars, license, latest release, default branch, README file name) is already in `catalog.json`. No request.
- **README and images** come from `raw.githubusercontent.com` and do not go through the API.
- **Releases** are the one API request per detail page, with ETag and a cache in SQLite. Fallback when the limit is reached: the repository's `releases.atom` feed, which gives versions and notes but no file sizes. Settled in step 2: the request is made only when the Releases tab is opened; the order on failure is feed, then the last API answer from the cache, then the error `rate_limited` with the reset time (`github_unavailable` when GitHub cannot be reached). The token comes from `IMAGELADEN_GITHUB_TOKEN` or the setting `githubToken`.
- **README of a repository outside the catalog** (`laden readme owner/repo`): `raw.githubusercontent.com/<repo>/HEAD/README.md`, which GitHub resolves to the default branch, so it needs no API request either.
- **Update check:** one request per installed app and day, also with ETag.
- **Within five minutes** an answer is used again without asking (2026-12-25), so checking, planning and showing an app cost one request, not three; a check the user starts, and every command, asks in any case, and so does an app whose feed names a release the answer lacks. When the limit is reached and the feed's newest release is the one of the last API answer, that answer is used, as it has the files.
- **No answer is not "up to date"** (2026-12-25): when only an old answer is left, a check fails with the reason and stores nothing. `laden update` and `--check` then end with `check_failed` and exit code 5. The last API answer stands in only while the feed names nothing newer and its newest release already had an AppImage. A repository that is gone (404) is named and fails no run.
- **A refused token** (401: expired or revoked) is not used for a day, then tried once more: requests go on with the other token (environment or settings) or without one, and the settings and `laden settings` say so. A new token is checked against `/rate_limit`, which costs nothing, before it is stored (`token_refused`). Requests to GitHub end after 20 seconds (2026-12-25).
- **Token:** optional in the settings, most easily through GitHub's device flow instead of a hand-made token. That raises the limit to 5,000 requests per hour.
- Verified in step 1 (2026-12-20, from a GitHub runner): **without a token, a 304 answer counts against the limit** like any other request (60 → 57 → 56 → 55 → 54 over three conditional requests). Only authenticated 304s are free. Consequences:
  - Without a token the ETag cache saves bandwidth but not requests.
  - The daily update check without a token reads the `releases.atom` feed of each repository first (no API request) and asks the API only for an app whose feed shows a new version, to get the asset list.
  - The interface suggests the token once more than a few apps are installed.

## First start and system integration

- **Getting it:** Imageladen is an AppImage itself. On first start it sets itself up like any other app: stored under `~/Applications/imageladen/`, start menu entry, icon, timer for the update check. It appears in its own "Installed" list.
- **Catalog without network:** a snapshot of `catalog.json` is embedded in the binary so the first start shows something immediately. It refreshes in the background afterwards.
- **Search:** runs locally with SQLite FTS5 over name, description and repository. Relevance (2026-12-24, weighed on the published catalog with everyday searches): the match (name 10, repository and description 2 each) times the logarithm of the stars, double for an app called exactly like the text. While searching, "Relevance" is the first of the sorts and the one chosen. A word the catalog does not know, not even as a beginning, is replaced by the word of the index closest to it (one slip up to seven letters, two from eight, none below four), and the result says so. German words find what the English descriptions call them, through a list in `shared/search-terms.ts`, in either language of the interface. "Hide small and old" (2026-12-24) leaves out projects with fewer than 10 stars, without a release in two years, and archived ones; it is off at first and kept in the browser, like the view. When it leaves nothing, the page offers to switch it off.
- **Opening `.AppImage` files:** Imageladen registers as a handler for this file type. A double click on a downloaded AppImage leads to the adopt dialog. Being listed puts it under "Open with" only; making it the default is the setting `openAppImages` (2026-12-21, at the user's request; `server/handler`): it is read from the user's `mimeapps.list`, not stored, and is null while Imageladen has no start menu entry. On puts `imageladen-imageladen.desktop` first for both types in `$XDG_CONFIG_HOME/mimeapps.list` and in each `<desktop>-mimeapps.list` of `XDG_CURRENT_DESKTOP` that names them, as those win; the app before stays behind it in the list, so off only takes Imageladen out and nothing else is stored. Discover asks once (a hint with "Turn on" and "Not now", remembered in the browser); `laden settings set open-appimages on|off`.
- **Notifications:** `notify-send` when updates are available and after automatic updates.
- **Right click on the launcher:** `Actions` in the `.desktop` file for "Check for updates" and "Installed apps".
- **Starting apps:** "Open" starts the app detached from the service. An update never replaces a running file; it puts the new version next to it and switches the entry.
- **Removing Imageladen:** the managed apps always stay, with their files and start menu entries (settled in step 7: no prompt, as the command line never asks one).
- **No tracking:** requests go only to GitHub and to the catalog.

**Settled in step 7**
- Self setup goes through `adopt`: the first start of the AppImage (no arguments, `$APPIMAGE` inside `$APPDIR`) moves it, or copies it when moving fails, to `~/Applications/imageladen/v<version>.AppImage` and adopts it with the repository `firsttris/imageladen` (`shared/self.ts`). From then on it is an installed app like any other: it shows in "Installed", and `laden update imageladen` and the daily check update it from its releases. A start of an AppImage that is already managed changes nothing (`managed`).
- `laden setup` does the same without the browser (over SSH, in scripts) and answers `{state, version, timer}`; outside an AppImage it fails with `not_appimage`.
- The command `laden` is a symlink `~/.local/bin/laden` to the active version, made only when that name is free or already ours; it follows every update and version switch and goes with `laden remove imageladen`. When the name belongs to something else the timer runs the AppImage file itself and is rewritten after each update.
- The daily check is switched on at the first start (unless the timer already exists); its `ExecStart` is the `laden` link when it is ours.
- `laden open [<file>] [--updates | --installed]` serves the interface on 47800 (another free port when that is taken), opens it in its own window (see "Settled after release 0.0.1") and ends a few minutes after the last window closed. The desktop entry runs `open %f` with the MIME types `application/vnd.appimage` and `application/x-iso9660-appimage`; a file passed this way is offered for adopting even outside the scan folders (`offered`), and the interface opens on "Installed" with the adopt dialog (`?adopt=1`). The actions run `open --updates` (`?check=1` checks at once) and `open --installed`.
- The AppImage (`scripts/appimage.ts`) holds the compiled binary as `usr/bin/imageladen`, built with `bun build --compile` for x86_64 and aarch64, packed by appimagetool 1.9.1 with the type 2 runtime 20251108 (both pinned by SHA-256 in `.github/actions/appimage-tools`) and update information `gh-releases-zsync|firsttris|imageladen|latest|Imageladen-*-<arch>.AppImage.zsync`. CI builds both, and a smoke test (`scripts/appimage-smoke.ts`) runs the real AppImage in a temporary `HOME`: setup, a second start, a self-update from version 99.0.0 against the GitHub mock, the link, the entry and the timer.
- Releases embed the **published catalog** as their snapshot (2026-12-21): `scripts/release-snapshot.ts` downloads `DEFAULT_CATALOG_URL` and makes its icons and screenshots absolute addresses (`catalog/snapshot.ts`), since relative ones would point into the binary; `bun run appimage` embeds it. `scripts/appimage.ts` refuses a snapshot with relative paths (such as a local build in `catalog/out`). Locally the download is optional; in CI a tag fails without it, and the smoke test checks that the embedded catalog answers with the catalog address unreachable. With network, the service then loads the published catalog as usual, which takes the snapshot's place. The snapshot carries the collections of `featured.json` under `featured` in the same file (2026-12-24), so Discover is complete without network; without any collection the app of the week takes the whole width.
- Releases: `bump.yml` (shared `bump-version.yml`) sets the version and pushes the tag; `release.yml` runs the CI on the tag and makes the GitHub release with the AppImages and their `.zsync` files (shared `github-release.yml`).
- Docs: Astro Starlight with `@speicherstadt/docs` (`website/`, built from `docs/`), built and checked (`check:dist`) in pull requests and published to GitHub Pages under `docs/` from main together with the demo and the catalog (`pages.yml`); `docs/PLAN.md` and `docs/mockup/` are left out of the site. The pictures (`docs/screenshot-*.png`, light and dark) come from `e2e/zz-docs-screenshots.spec.ts` through `bun run docs:screenshots`, run by "Update screenshots" (`screenshots.yml`, shared `screenshots.yml`) by hand and after each release.

**Settled after release 0.0.1** (2026-12-21)
- The interface opens in its **own window**, as in `Speicherstadt/abgeholt` (`src/server/window.ts`): `server/window.ts` starts the first browser found from Chrome, Edge, Brave and Chromium (installed, then Flatpak) with `--app=<address>`, a profile of its own (`~/.local/share/imageladen/window`, for a Flatpak `~/.var/app/<id>/data/imageladen-window`, for the Chromium snap, which may not write hidden folders and comes before Ubuntu's `chromium-browser` wrapper, `~/snap/chromium/common/imageladen-window`), `--class=Imageladen` and a window of 1280×860; without one it opens a tab with `xdg-open`. Chosen over Tauri (WebKitGTK, see "No Tauri") and Electron (a second runtime of 100 MB). The setting `ownWindow` (`laden settings set own-window on|off`, default on) switches it off; it applies from the next start.
- So that the taskbar shows the window under the entry's icon, the desktop entry carries `StartupWMClass`: `Imageladen` under X11, and under Wayland the app id Chrome gives an app window, `chrome-127.0.0.1__-Default`, which depends on host and path only. The window therefore always opens at `/` and the start page forwards `?open=installed|updates|adopt` to "Installed" with `check=1` or `adopt=1`. The class is written at every start from a graphical session (`followSelf`), so it follows a change between X11 and Wayland; the daily timer, which runs without one, leaves it as it is. The Wayland app id is the one of Chrome and Chromium; whether Edge and Brave use another prefix is not checked yet.

**Delta updates** (2026-12-24, `server/installer/delta`): when a release has `<file>.zsync` beside the AppImage and GitHub gives its SHA-256, an update looks for the blocks of the new file in the installed one, copies those and downloads the rest with Range requests, four at a time, gaps under 64 KB closed. It is our own reader of the zsync 0.6 control file, as `zsync2` and `appimageupdatetool` would be a second program to install. The result counts only with the SHA-256; with less than a fifth saved, a server without ranges, a part left from an earlier try, or anything else going wrong the whole file is downloaded as before. A cancelled delta starts over, as nothing of it is kept.

**Restricted apps** (2026-12-24, `server/installer/sandbox`): off by default and switched on per app ("Restrict access to files" in the row's menu, `laden sandbox <id> on`). The start menu entry and "Open" then run the script `~/.local/share/imageladen/sandbox/<id>/start`, which starts the AppImage through bubblewrap; it is written again with every version, and needs no running Imageladen.
- The app sees a home folder of its own (`sandbox/<id>/home`), `Downloads`, the files it is opened with, and the system read-only. It keeps network, screen, sound and the graphics card. The session bus stays out, because over it an app can start programs outside; notifications, tray icons and the desktop's own file dialogs over portals go with it. Under X11 an app can still read the keyboard and other windows: this protects files, it is no full isolation.
- Only files the user opens are handed over: in the entry the app's own arguments come first, then the mark `--imageladen-files`, then the field code, so an app cannot name files for itself (`Exec=AppRun .ssh/id_rsa %U`). Links in `Downloads` that lead out of it are not followed, as the app can make them.
- AppImages cannot mount themselves inside, so the runtime unpacks (`APPIMAGE_EXTRACT_AND_RUN=1`), which makes the start slower.
- Switching on tries bubblewrap first; where it is missing or not allowed (Ubuntu 24.04 restricts user namespaces through AppArmor) the answer is `sandbox_unavailable` and nothing changes. A restricted app never falls back to a start without the restriction. Interrupted halfway, the record may call an app unrestricted that is restricted, never the other way round, and switching again repairs it.
- The app's own home folder stays when the app is removed or let out again, as it holds its data. The exported list of apps does not carry the restriction.

**Taking the apps along** (2026-12-24): `laden export`, or "Save list" in the settings, writes the installed apps as JSON (`shared/app-list.ts`: id, name, repository, update mode, pin, and which of several files); `laden import` or "Load list" installs those that are missing on another computer. An app there is left as it is. An app goes by its catalog id while that still names the same repository, else by the repository; a pinned one gets its pinned version, the others the newest. Apps without a known repository and Imageladen itself are not listed. In the service three download at a time, and one failure does not stop the others.

**Choosing among several files** (2026-12-21, at the user's request after Eglantine-Community/Eglantine v1.1.0, which offers `eglantine_v1.1.0_linux-x86_64.AppImage` and `…-x86_64-pgo.AppImage`, installed from a file Gear Lever had renamed to `eglantine.appimage`)
- The choice is asked where the action starts, not in the *Releases* tab: *Update* in the list of installed apps, *Install* on the detail page, *Install this version* and *Switch* in the *Releases* tab and in "Switch version". The API answers `ambiguous_asset` (409) with `candidates` (name and size of each file for this machine) before any job starts; a small dialog lists them, and the choice repeats the request with `asset`. `POST /api/installed/:id/update` takes an optional body `{ asset }`; `POST /api/installed/:id/version` plans a download before its job for the same reason.
- A file chosen among several is remembered per app as its **variant**: the file name in lower case with the release's tag (or the tag without `v`) replaced by `{version}`, e.g. `eglantine_{version}_linux-x86_64-pgo.appimage` (`installed_apps.asset_choice`, `variantOf` in `server/assets`). Of a prefixed tag (`desktop-v1.2.3`) the version alone counts too, and a number of eight digits or more, a date or a build, becomes `{stamp}` (2026-12-25). Other numbers stay, because `ubuntu22.04` and `ubuntu24.04` are different builds. A name the release would have picked anyway is no choice and is not stored.
- Later releases with several files take the one with the same variant, in the interface, `laden update`, "Update all" and the daily check alike. Without a remembered choice the variant of the installed file decides. Neither is a guess: it settles the release only when exactly one file matches; otherwise the user is asked (the daily check leaves the app as it is and sends "Choose the file for the update: …", `laden update --scheduled` lists it under `choose`).
- `laden update <id> --asset <name>` names the file like `install --asset` and `version --asset`; without it the error lists the files with their size, and `--json` carries them as `candidates: [{ name, size }]` (before, the names only).

## Special cases with AppImages

- Old type 1 AppImages do not know `--appimage-extract`. The app then gets a plain entry.
- **Rolling releases** (2026-12-25): a project that publishes every build under one tag (`continuous`, `nightly`; `isRolling` in `shared/tag.ts`) replaces the files of the same release. An app installed from such a tag has an update when the file's digest differs from the installed one (`newerBuild` in `server/assets`); the check stores it as `continuous+3f2a91c0`, the tag and the start of the new digest. The new build becomes `continuous`, the one before takes its own `continuous+…` and stays on disk as the previous version always does. While the tag is there the app follows it: a stable release beside it is no update, wherever GitHub lists it. The feed does not list files, so these apps cost one API request a day even without a token. Without a digest nothing tells the builds apart, and no update is offered.
- **A file whose end is missing** (2026-12-25): the SquashFS superblock says how long the image is (`bytes_used`), so a file shorter than that was cut off (`isCutOff` in `server/appimage/squashfs.ts`). Installing refuses it with `incomplete_file` when the release has no digest, which would have noticed; the scan marks it `incomplete`, and it is not adopted.
- **A new version that does not start** (2026-12-25): when an app ends with an error right after opening and its version was made active less than 14 days ago, the interface offers the version before it (`versionBefore` in `shared/installed.ts`). Going back pins it, as the next daily check would otherwise bring the broken one again.
- Releases that wrap the AppImage in an archive are out of scope for the first version.
- Installation is always for the current user only, never system-wide.

## Part 3: API

The interface talks to the REST API through the typed Hono client. Routes call the core modules and hold no logic of their own.

```
GET    /api/catalog?q=&category=&sort=
GET    /api/featured
GET    /api/apps/:id
GET    /api/apps/:id/readme
GET    /api/apps/:id/releases
GET    /api/apps/:id/download              size and checksum of what an install would download
GET    /api/installed
POST   /api/installed                {id | repo, version?, asset?}
DELETE /api/installed/:id
POST   /api/installed/:id/update
POST   /api/installed/:id/version    {version, pin?, asset?}
PATCH  /api/installed/:id            {mode}
PUT    /api/installed/:id/sandbox    {on}
POST   /api/updates/check            {force?}
POST   /api/updates                  (every pending update, as jobs)
POST   /api/sources/github/preview   {url}
GET    /api/scan
POST   /api/scan/adopt               {path}
POST   /api/installed/:id/open
DELETE /api/installed/:id/versions         all versions but the active and the pinned one
GET    /api/app-list                       the installed apps as a list for another computer
POST   /api/app-list                       installs those of a list that are missing
GET    /api/jobs, DELETE /api/jobs/:app   (running installs, cancel)
GET    /api/events                   (Server-Sent Events: progress)
GET    /api/settings, PUT /api/settings
GET    /api/self                     (running, installed and newer version of Imageladen)
POST   /api/self/restart             (start the installed version, end this one)
```

Inputs and outputs are Zod schemas shared by the interface, the API and the command line. An OpenAPI document can be generated from them later.

## Command line (also for agents)

The same binary is service and command line. The commands use the core modules directly and need no running service. Everything the interface can do works here too.

```
laden search <text> [--category <key>] [--limit n]
laden info <id|owner/repo>
laden readme <id|owner/repo>
laden releases <id|owner/repo>
laden install <id|owner/repo|github-url> [--version v] [--asset name]
laden remove <id>
laden list [--updates]
laden update [<id>] [--check]
laden version <id> <version> [--pin | --unpin]
laden mode <id> <auto|notify|manual>
laden sandbox <id> <on|off>
laden update --scheduled   (what the daily timer runs)
laden clean [<id>] [--dry-run]
laden export [<file>]
laden import <file> [--dry-run]
laden settings [set <key> <value> | unset <key>]
laden scan
laden adopt <path> [--repo owner/repo] [--id id] [--version v]
laden open [<file>] [--updates | --installed]   (starts the service and opens the interface)
laden setup           (sets up the AppImage it runs from, without the browser)
laden serve           (the service only)
```

**Rules that make it usable for agents**
- `--json` on every command: one JSON document on stdout, the same Zod schemas as the API. Progress and hints go to stderr.
- Never a prompt. Anything ambiguous ends with an error and the list of options, for example several matching assets, and is resolved with `--asset`.
- Fixed exit codes: 0 success, 1 error, 2 wrong usage, 3 not found, 4 ambiguous, 5 network or GitHub rate limit.
- Errors carry the same code as in the interface (`no_matching_asset`).
- `--dry-run` on `install`, `remove` and `update` shows what would happen.
- `--help` on every command, with examples.
- A lock file per app guards concurrent access by the service and the command line.

**Plus a skill:** `SKILL.md` in the repository describes the commands and typical flows ("find and install X", "keep everything up to date"). An MCP server is not needed at the start; it would be a thin wrapper around the same core functions if a chat client without a shell ever needs it. Written (2026-12-21) as an Agent Skill at the root of the repository (`SKILL.md`, with `name` and `description` in its front matter): setting up, the exit codes and what to do on each, finding and installing, updates, versions and pins, adopting, removing; linked from the README and the command line page.

## Part 4: Interface

Screens as in the mockup:
1. Discover (featured app, collections, the lists Trending, Popular, New and Updated)
2. Category and search
3. Detail page (header, screenshot gallery, README, releases, trust facts)
4. Installed and updates
5. Dialog "Add from GitHub"
6. Dialog "Switch version"
7. States while installing
8. Settings (GitHub token, folders, default for updates) and adopting existing AppImages, without a mockup

A GitHub link pasted into the search opens the "Add from GitHub" dialog directly.

**The search field** belongs to the layout, not to Discover and the search screen (2026-12-25, `src/components/search-box.tsx`): the first letters lead from one to the other, and a field of each page lost the focus and the letters typed meanwhile. The apps shown stay until the next answer is there. Catalog answers are used again for an hour, errors never. `/` and Ctrl+K lead to it from every page unless a dialog is open; a search that finds nothing in its category offers all of them. A pointer that rests on an app for 150 ms loads its page and README ahead (2026-12-25).

**The service gone** (2026-12-25): a request without a connection is the error `service_unreachable`, which only the interface says; when the event stream stays away for five seconds a notice stands above every page, and once it is back everything shown is read again. The code of all pages is loaded a second after the start, so a page still opens then.

**An installed app** always offers *Open* and *Remove*, whatever went wrong with an update; the reason stands in the status line. Apps an update check got no answer for are named on *Installed* with the reason (2026-12-25).

**Links within a README** lead to its headings: ids as GitHub makes them, with `readme-` before (`server/github/anchors.ts`), followed without changing the address, as the demo keeps its page after `#`.

Scroll bars are slim and rounded, without a track or arrow buttons, in light and dark (2026-12-23, at the user's request; `src/styles.css`).

The sidebar stays in the window while the page scrolls past it (2026-12-21, at the user's request: in a long category "Add from GitHub" at its bottom moved away with every page that loaded). It is as high as the window and sticky (`position: sticky`), so the window stays the one scroll container and the virtual lists, the reset to the top on a new page and the restored position on Back and Forward (`scrollRestoration` of TanStack Router) keep working on it (a list left for an app keeps its measured rows and width, so Back shows the same apps, not only the same offset); when the sidebar is higher than the window, only its category list scrolls, the links above it and "Add from GitHub" and Settings below it stay. Below 780 px wide (a phone, a window on half a laptop screen) a bar at the top holds the name and a menu button; the sidebar opens from it as a drawer over the page, closes on every navigation (the link of the page already open included), with Escape, a tap beside it and when the window grows past 780 px, and the page behind holds still while it is open (decided 2026-12-21: before, the whole sidebar came first and the page started screens further down). `e2e/mobile.spec.ts` checks this on a phone-sized window, and that no page is wider than it (Discover also at 360 px, the narrowest common phone).

Dropdowns are one component, `src/components/ui/select.tsx` (shadcn's Select on `@radix-ui/react-select`, 2026-12-21, at the user's request): a trigger like the outline buttons and a list in the card colours, each update mode with a line on what it does; no native `<select>`.

Search and categories show the apps as a grid of the cards from Discover (as many columns as fit, at least 280 px each) or as a list, one app per row with its category; a toggle beside the sort switches, grid by default, and the browser keeps the choice (`localStorage`, 2026-12-21, at the user's request). Both are virtual lists of rows.

Discover, changed from the mockup at the user's request (2026-12-21, compared with the store Bazaar): the cards have a glow instead of one flat colour; the app of the week shows the first picture of its README (else the catalog's screenshot) beside its name, or a large icon without one; a collection card shows its first apps' icons. Below them the lists are tabs (Trending, Popular, New, Updated, as in Bazaar; Trending first) with apps as cards in the full rows that fit on one screen with "Show all" below them (the columns that fit times the rows below the tabs, one to six rows of a fixed height that holds a two-line sentence, `cardsThatFit`; 2026-12-21, at the user's request, instead of a fixed twelve; no row is cut off at the window's bottom): icon, name, the one sentence from the catalog, a category chip, the stars and the rank, the age of the repository or the date of the last release; "Show all" leads to the full list. A list shows one build per repository (`onePerRepo`), and the catalog names builds of one repository that share a name after their suffix, "Neovim (Nightly)" (`nameVariants`). Icons are shown without a tile behind them.

**Language and colours** can be chosen in the settings (`language`: system, en, de; `theme`: system, light, dark; 2026-12-24). The service stores them, as the own window and a browser tab are two browsers to the interface and the notifications speak the language too; the browser keeps a copy (`imageladen.appearance`), so a start does not change colours halfway. Both take effect without a reload (`src/lib/appearance.ts`). The tokens in `src/styles.css` are written with `light-dark()`.

**Size and checksum** stand among the trust facts (2026-12-24). They cost the one API request of the detail page, so without a token they are asked for on a click ("Look up the size"); with one they come by themselves. An app whose description begins with "Unofficial", as the sources mark clients not made by the service they are for, carries that as a tag.

**What's new** beside a waiting update, in the list and on the detail page, opens the notes of the releases between the installed version and the newest, without previews, and updates from there (2026-12-24). They come from `/api/apps/:id/releases`, whose answer the update check has cached.

In the list of installed apps a row shows the update mode, *Update* (*Cancel* while it runs) and *Open*; "Switch version" and *Remove* are in a menu behind three dots, and removing asks once more in the row (2026-12-24, before all of them stood side by side).

Counts are passed to the messages as numbers; the message chooses singular or plural and writes the number in its language (`count: plural`, `count: number`). "When installing" names the folder of the settings and says what the daily check will do with the app (2026-12-24, before it always promised ~/Applications and automatic updates).

For an installed app the header of the detail page offers *Open* and *Remove*, and *Update* first when a newer version is known; cards and list rows mark installed apps (2026-12-24).

"Back" at the top of the detail and collection pages returns to the page the user came from (a category, a search, Discover), or to Discover when the page was opened directly.

On the detail page the repository tag in the header is a link that opens the project's GitHub page in the browser. Links inside the README also open in the browser; relative links are rewritten to the repository for that.

## Localization

Paraglide JS (inlang) from the start, so no fixed texts end up in components.

- **Languages:** English and German at launch. English is the base language.
- **Files:** `messages/en.json` and `messages/de.json`, settings in `project.inlang/settings.json`.
- **Integration:** the Paraglide plugin in the Vite build of the interface. Components call the generated functions (`m.install()`, `m.update_available({ from, to })`). Unused messages are dropped by the build.
- **Choosing the language:** first the user's setting, then the browser language, then English. No language in the URL, because the app runs locally and is not indexed.
- **Texts from the service:** the API returns errors as a code with parameters (`{ "code": "no_matching_asset", "arch": "x86_64" }`); translation happens only in the interface. The service itself stays language-free.
- **Command line:** output in English, and language-free anyway with `--json`.
- **Not translated:** descriptions from the catalog and READMEs stay in the project's language, mostly English. Category names are our own texts and are translated; the catalog stores fixed keys (`development`, `games`).
- **CI:** `checks i18n` from `@firsttris/checks` verifies the same keys and placeholders in every language, unused messages and fixed texts in code.

**README in the interface (settled in step 2)**
- The service renders the README (Markdown with `marked`, other formats as plain text) and sanitizes it with `sanitize-html`: no scripts, styles, frames, forms or event handlers. Relative images point to `raw.githubusercontent.com`, relative links to the file on `github.com`, both resolved against the README's folder; `github.com/…/blob/…` images are rewritten to raw. Links open in the browser.
- Headings move down so the README's top heading is an h2 under the app's name; release notes start at h3 under the release's h2.
- Second line of defence: HTML pages of the interface carry a Content-Security-Policy (scripts, connections and frames only from the service itself, pictures from any https host) and `Referrer-Policy: no-referrer`.

## Part 5: Tests and CI

- **Unit (Vitest):** `assets` with real release responses as fixtures (many cases), the parsers of the catalog build, generating the `.desktop` file, rewriting README links.
- **Integration:** `installer`, `updater` and `scanner` with a temporary `HOME` and a small test AppImage. GitHub is replaced by a local mock.
- **End-to-end (Playwright):** one run: search, install, update, switch version, remove. Plus an accessibility test that opens every page of the route tree (`checks pages`). The e2e run serves a fixture catalog (`e2e/service.ts`) and a fake GitHub on port 47898 (`e2e/mock-github.ts`), pointed to by `IMAGELADEN_GITHUB_API`, `_WEB` and `_RAW`.
- **README acceptance:** `scripts/check-readmes.ts` renders the READMEs of 50 sample apps of a fresh catalog build as the service does and asks every picture and repository link; it runs in `catalog.yml`. It fails when a README cannot be loaded and lists dead links split into those the README wrote as absolute URLs and those Imageladen rewrote, for review by hand (a file a README links that its repository lacks is dead on GitHub too).
- **Step 2 accepted (CI, 2026-12-20, 50 samples from a 500-entry build):** 50 of 50 READMEs rendered, 958 pictures and repository links checked. The first run found one rewriting bug: `../../releases` must resolve against the README's page on GitHub (`…/blob/<branch>/README.md`) and leads to the repository's releases; fixed. Afterwards no dead link is Imageladen's: 5 rewritten links name files the repositories do not have (two `LICENSE`, three demo images, checked on raw.githubusercontent.com), 9 absolute links are dead upstream (avatars of deleted accounts, pages behind GitHub's login, disabled discussions).
- **Screenshots:** for the README and docs through the "Update screenshots" workflow. They show 16 made-up apps of their own (`e2e/showcase/`, 2026-12-22, at the user's request, after `scripts/screenshots-art.mjs` in firsttris/laufzeit), each with an icon drawn as SVG, instead of the tests' sample catalog, whose apps have no icons: letter tiles looked like missing pictures. No real app's name or logo is used. Release dates count back from the day the pictures are taken, and only one app has a catalog screenshot, so the app of the week is always the same.
- **Checks:** `@firsttris/checks` with `file-size` (400 lines), `pages`, `i18n`, `cycles` and `let`, set up through `checks.json`.
- **CI:** own `ci.yml` with the shared header: Biome, `tsc --noEmit`, checks, Vitest, Playwright, build of the binary and the AppImage.

## Repository and delivery

- **Templates:** README from `templates/README.template.md`, CLAUDE.md from `templates/CLAUDE.template.md`, functional code style as described there.
- **Language:** everything in English, see "Language".
- **Releases:** version in `package.json`, tag `vX.Y.Z` through the shared `bump-version.yml` workflow. `release.yml` calls the project's CI first, builds the AppImage and creates the GitHub release with `github-release.yml`. There is no Docker image.
- **AppStream metadata (decided 2026-12-23):** the AppImage carries `usr/share/metainfo/io.github.firsttris.imageladen.appdata.xml` and the icon as SVG besides the PNG, for its entry in AppImageHub (`AppImage/appimage.github.io`). The suffix is the older `.appdata.xml`, as that catalog reads summary and description from no other (`code/worker.sh`). Its screenshots are the pictures in `docs/` on `main`. The entry itself is one file there, `data/Imageladen`, with the repository's address; everything else the catalog takes from the AppImage of the newest release. The README calls Imageladen a beta until 1.0.
- **Self-update:** the app updates itself from its own GitHub releases, with the same logic as for every other app. The foot of the sidebar shows the running version and, when the interface opens (a check at most every six hours), the newer release as *Update to vX*, which runs the usual update job. When the installed version is not the running one, *Restart to use vX* starts the installed AppImage with `open` (without the AppImage runtime's variables) and ends the running service half a second later; the new one opens its own window, on the usual port or another free one, and the old window closes itself (decided 2026-12-21). The restart answers `busy` while an install or update job runs, and a file that does not start (missing, not executable) answers `open_failed` and keeps the service running.
- **Demo (decided 2026-12-21):** the interface runs as a demo on GitHub Pages and is the site's start page, https://firsttris.github.io/imageladen/; the docs move to `docs/`, their old addresses forward (`pages.yml`), the catalog stays at `catalog/`. `bun run build:demo` (`vite build --mode demo`) starts from `src/demo/main.ts`, which answers `/api` in the page with the demo's Hono app (`src/demo/`) instead of the service: the catalog from `catalog/` next to it, searched in memory like the service searches SQLite; README and releases straight from GitHub through the service's github module (no token, 60 API requests an hour per visitor); installed apps and settings in localStorage. *Install*, *Update* and switching to a version not on disk download the real AppImage to the browser's downloads and record the app, with progress to watch, so Installed, versions and update modes can be tried. What needs the computer (starting an app, the scan, adopting, Add from GitHub, the token, the timer, opening AppImages, Imageladen's own update) answers `not_in_demo`. A banner at the top of the page (not above the sidebar, which keeps the height of the window) says it is a demo and links the latest release, in one short line on a phone; the sidebar links the docs. Routes live after `#` (hash history), as Pages knows no routes. `src/demo/routes.test.ts` fails when a route of the service has no answer in the demo, `src/demo/search.test.ts` compares the search with the service's, `e2e/demo.spec.ts` clicks through the built demo.
- **Renovate:** shared preset `renovate/default.json5`.
- **Docs:** a site on GitHub Pages built with **`@speicherstadt/docs`** (Astro Starlight, decided 2026-12-30; before that Zensical), the same look across the owner's projects. Start page and overview in English and German, the other pages in English. `tech-stack.md` still names MkDocs Material; align it there.
- **README:** modelled on the README of `Speicherstadt/haben` (and `templates/README.template.md`).
- **License:** GPL-3.0-only according to the license table (a program installed on a machine, like Prefixr), with `LICENSE` and `NOTICE`.

## Order of work

| Step | Content | Result |
|---|---|---|
| 1 | Catalog build, `catalog` | `catalog.json` exists, search works |
| 2 | `github`, detail page | browsing with README |
| 3 | `assets`, `installer`, `registry`, command line with `--json` | install and remove; usable from here on, also for agents |
| 4 | `updater`, releases tab, switch version | complete management |
| 5 | "Add from GitHub", `scanner` | everything outside the catalog |
| 6 | Settings, error cases, timer | fit for daily use |
| 7 | Packaging as an AppImage, self-update, docs | release |

## Acceptance per step

So that an agent can finish each step on its own, each has a verifiable goal:

| Step | Done when |
|---|---|
| 1 | `catalog.json` holds more than 9,000 entries with repository, category and icon; `laden search api --json` returns hits |
| 2 | For 50 samples from the catalog the detail page shows README and images without dead links |
| 3 | `laden install`, `laden list` and `laden remove` pass the integration test with a temporary `HOME`; the start menu entry is valid (`desktop-file-validate`) |
| 4 | Update, switching version and pinning pass the integration test against the GitHub mock |
| 5 | A repository outside the catalog can be added, an existing AppImage adopted |
| 6 | Every error case has a test and a translated message |
| 7 | The published AppImage sets itself up on a fresh system and updates itself |

## Later ideas

- Export and import the list of installed apps
- Clean uninstall including configuration (`--appimage-portable-home`)
- Community collections by pull request
- "Add to Steam", for games only
- Per-app sandbox with bubblewrap

## Open decisions

Settled: docs tool `@speicherstadt/docs`, README and docs after `Speicherstadt/haben`; the catalog under GPL-3.0-only with its sources credited ("Part 1", "Open"); hosted on GitHub Pages under `catalog/` next to the docs (2026-12-20).

The command stays **`laden`** (2026-12-20). Checked that day: no Ubuntu package in any suite has `laden` in its name or a file named `laden` (noble); PyPI has no `laden`; crates.io's `laden` is a library without a program; npm's `laden` is a single placeholder version from 2023 whose `bin` would only collide after a global `npm install -g laden`. Arch, Fedora and Nix could not be reached from the session that checked. Where the name is taken all the same, Imageladen leaves the other `laden` alone (`linkSelf`) and the daily check runs the AppImage itself (see "Settled in step 7").

No decision is open at the moment.

