# Imageladen

An app store for AppImages: browse a catalog, read the project's GitHub README as the description,
install with one click. Imageladen adds the app to the start menu, keeps it up to date, can switch
back to older versions and cleans up on removal. It also ships a CLI (`laden`) with JSON output for
agents.

Status: in development, see the order of work in the plan. Working so far: the catalog, browsing by
category, search, collections, the detail page with README, screenshots and releases, installing
and removing apps with a start menu entry, the list of installed apps, updates, switching to
another version and pinning one, adding a repository outside the catalog by its GitHub link,
adopting AppImages that are already in `~/Downloads` or `~/Applications`, the settings (GitHub
token, update mode for new apps, folders to scan, notifications) and a daily update check as a
systemd user timer. An app that will not start for lack of FUSE can be started unpacked.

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
laden settings [set <key> <value> | unset github-token]   # github-token, default-mode, scan-folders, notifications, daily-check
laden update --scheduled          # what the daily timer runs: each app by its update mode
laden scan                        # AppImages on disk that are not managed yet
laden adopt <path> [--repo owner/repo] [--dry-run]   # takes one under management
```

Apps go to `~/Applications/<id>/`, their start menu entry to `~/.local/share/applications/`. The
current and the previous version stay on disk, a pinned one always; older ones are downloaded again
when needed.

Every command takes `--json` (one JSON document on stdout) and `--help`. Exit codes: 0 success,
1 error, 2 wrong usage, 3 not found, 4 ambiguous, 5 network or GitHub rate limit. Without a token
GitHub allows 60 API requests an hour; a token in the settings or `IMAGELADEN_GITHUB_TOKEN` raises
that to 5,000.

- Plan: [docs/PLAN.md](docs/PLAN.md)
- Mockup sources: [docs/mockup/](docs/mockup/)

## Language

Imageladen is an international project. Code, comments, documentation, commits, pull requests and
issues are in English. The app's interface is available in English and German.

## Development

Requires [Bun](https://bun.sh) (version in `package.json`).

```bash
bun install
bun run dev        # service on 127.0.0.1:47800 and the Vite dev server
```

Then open <http://localhost:5173/?token=dev>.

---

<div align="center">

<sub>License: <a href="LICENSE">GPL-3.0</a> · © Tristan Teufel and contributors<br>
Changed versions you pass on must offer their source code under the GPL; a commercial license without these obligations is available via <a href="https://teufel-it.de">teufel-it.de</a>.</sub>

</div>
