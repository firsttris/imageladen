---
name: imageladen
description: >-
  Find, install, update, switch and remove Linux apps packaged as AppImages with `laden`, the command line of
  Imageladen. Use when the user wants to install a Linux desktop app from GitHub, keep AppImages up to date, go
  back to an older version, or take AppImages they downloaded under management.
---

# Imageladen: AppImages from the command line

`laden` installs AppImages from the projects' own GitHub releases into `~/Applications/<id>/`, with a start menu
entry, for the current user only. It never needs root and never asks a question, so it is safe to run as an
agent. The commands work on their own; no service has to run.

## Before you start

- `laden --version` tells whether it is there. If not, Imageladen is not set up yet: download
  `Imageladen-<version>-<arch>.AppImage` (arch from `uname -m`: `x86_64` or `aarch64`) from
  <https://github.com/firsttris/imageladen/releases/latest>, `chmod +x` it and run it with `setup`. That moves it to
  `~/Applications/imageladen/` and links `~/.local/bin/laden`. If `~/.local/bin` is not on `PATH`, call the link
  by its full path.
- Always pass `--json`: one JSON document on stdout. Progress and hints go to stderr; don't parse them.
- Without a token GitHub allows 60 API requests an hour. If you hit exit code 5 with `rate_limited`, tell the user
  about `laden settings set github-token <token>` (a token without any scopes is enough) instead of retrying.

## Exit codes

| Code | Meaning | What to do |
|---|---|---|
| 0 | success | |
| 1 | error | read `error.code` and `error.message` |
| 2 | wrong usage | check the command against `laden <command> --help` |
| 3 | not found | search again, or use `owner/repo` |
| 4 | ambiguous | pick a `name` from `error.candidates` and pass it (`--asset`) |
| 5 | network or GitHub's rate limit | see above |

Errors look like `{"error":{"code":"ambiguous_asset","message":"…","version":"v1.2.0","candidates":[{"name":"…","size":123}]}}`.

## Find and install an app

```bash
laden search "markdown editor" --json      # {total, entries: [{id, name, summary, repo, category, stars, lastRelease, installed}]}
laden info marktext --json                 # one entry, with the README path and the license
laden readme marktext                      # the project's README as text, to check it is the right app
laden install marktext --dry-run --json    # which release and which file it would take
laden install marktext --json
```

- An app outside the catalog works by repository or link: `laden install owner/repo` or
  `laden install https://github.com/owner/repo`. It needs a release with an `.AppImage` file for this machine.
- A specific version: `--version v1.2.0`. Several fitting files in one release end with exit code 4; choose one of
  `error.candidates` with `--asset <file name>` (prefer the plain build over `-lite`, `-debug` and the like, and ask
  the user if it is not clear).
- Prefer the catalog id from `search` over guessing a repository; when you are not sure it is the app the user
  means, compare `summary` and `repo`, or read the README.

## Keep everything up to date

```bash
laden list --json               # installed apps: [{id, name, repo, activeVersion, latestVersion, mode, versions}]
laden list --updates --json     # checks now: [{app, current, latest, available, pinned, error?}]
laden update --dry-run --json   # what would be installed
laden update --json             # every app with an update; pinned apps are left alone
laden update marktext --json    # one app
```

When GitHub cannot be asked about an app, the update ends with `check_failed` and exit code 5; the apps are in
`error.unchecked`. It does not mean that they are up to date.

An update puts the new version next to the running one and switches the start menu entry; the previous version
stays on disk. A project that replaces the files of one release (`continuous`) gets updates named after the file's
digest (`continuous+3f2a91c0`). When the new release has several files for this machine and neither an earlier choice nor the
installed file's name settles it, the update ends with exit code 4 and `error.candidates`; pass one with
`laden update <id> --asset <file name>`, and later updates take the same kind of file. The daily check (a systemd user timer) does this by itself according to each app's mode:
`laden mode <id> auto|notify|manual`.
`laden sandbox <id> on|off` starts an app without access to the user's files; it needs `bwrap`, else `sandbox_unavailable`.

## Go back to a version, or stay on one

```bash
laden releases marktext --json             # the releases with their files
laden version marktext v0.17.1 --json      # from disk when it is there, else downloaded
laden version marktext v0.17.1 --pin       # and stay there: updates leave it alone
laden version marktext v0.17.1 --unpin
```

## AppImages the user already has

```bash
laden scan --json                                         # AppImages in ~/Applications and the scan folders (default ~/AppImages, ~/Downloads)
laden adopt ~/Downloads/Some-App-2.1.0-x86_64.AppImage --repo owner/some-app --json
```

`--repo` makes updates possible; without it the app is managed but not updated. With a repository the version
comes from the release whose file has the same SHA-256. `--dry-run` shows the result first. A file that is the
same as an installed version ends with `duplicate` (exit code 1) and stays where it is; `laden scan` marks such
files with `duplicate`. One whose end is missing is marked `incomplete` and refused with `incomplete_file`. Installing a repository whose release was adopted without one updates that app instead
of adding a second (`recognised` in the JSON).

## The same apps on another computer

```bash
laden export my-apps.json
laden import my-apps.json --dry-run --json
laden import my-apps.json --json
```

One app that fails does not stop the others: the answer has a `status` for each, the exit code is that of the first
failure, and running it again continues.

## Remove

```bash
laden remove marktext --dry-run --json
laden remove marktext --json      # the app's files, its start menu entry and its icon
```

Remove only what the user asked to remove. `laden remove imageladen` removes Imageladen itself; the apps it
installed stay and keep working.

## Good to know

- Everything is under the user's home: apps in `~/Applications/<id>/`, entries in `~/.local/share/applications/`,
  data in `~/.local/share/imageladen/`. Don't edit these by hand; use the commands, which keep the database right.
- A lock per app keeps two changes to the same app apart; exit code 1 with `busy` means: try again in a moment.
- An app that will not start often lacks FUSE 2 (`libfuse2`); installing it needs root, so tell the user the
  command for their distribution instead of running it.
- The interface for a person: `laden open` (or `laden open --updates`).
- Full reference: <https://firsttris.github.io/imageladen/command-line.html>.
