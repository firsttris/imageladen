---
description: >-
  The command line of Imageladen, laden: every command, --json output, fixed exit codes and no prompts, so
  scripts and AI agents can find, install and update AppImages.
---

# Command line and agents

The AppImage is also a command line. After the first start it is on your PATH as `laden` (a link in
`~/.local/bin` to the active version). The commands work on their own; no service needs to run.

```bash
laden search <text> [--category <key>] [--sort trending|popular|new|updated|name] [--established] [--limit n]
laden info <id|owner/repo>           # what the catalog knows about an app
laden readme <id|owner/repo>         # the project's README as text
laden releases <id|owner/repo>       # releases with their files
laden install <id|owner/repo|github-url> [--version v] [--asset name] [--dry-run]
laden list [--updates]               # installed apps; --updates checks now and lists the updates
laden update [<id>] [--check] [--dry-run]   # installs updates, pinned apps left alone
laden update --scheduled             # what the daily timer runs: each app by its update mode
laden version <id> <version> [--pin | --unpin]   # switches version, from disk when it is there
laden mode <id> <auto|notify|manual> # what the daily check does with an app
laden sandbox <id> <on|off>          # starts an app without access to your files
laden remove <id> [--dry-run]        # removes the files, the start menu entry and the icon
laden scan                           # AppImages on disk that are not managed yet
laden adopt <path> [--repo owner/repo] [--id id] [--version v] [--dry-run]
laden clean [<id>] [--dry-run]       # delete earlier versions to free their space
laden export [<file>]                # the installed apps as a list, for another computer
laden import <file> [--dry-run]      # install the apps of such a list
laden settings [set <key> <value> | unset github-token]
laden setup                          # set Imageladen up from its AppImage, without the browser
laden open [<file>] [--installed | --updates]   # start the service and open the interface
laden serve [--port n]               # the service only
```

`laden <command> --help` explains a command with examples. For coding agents, [SKILL.md](https://github.com/firsttris/imageladen/blob/main/SKILL.md)
describes the commands and the typical flows as an Agent Skill.

## Rules that make it usable for agents

- `--json` on every command prints exactly one JSON document on stdout, with the same fields as the interface's
  API. Progress and hints go to stderr.
- It never asks. Anything ambiguous ends with an error and the options, for example several AppImages in a
  release; `--asset` settles it (`install`, `update <id>`, `version`), and later updates of that app take the
  same kind of file.
- `--dry-run` on `install`, `update`, `remove` and `adopt` shows what would happen.
- A lock per app keeps the command line and the interface from changing the same app at once.

| Exit code | Meaning |
|---|---|
| 0 | success |
| 1 | error |
| 2 | wrong usage |
| 3 | not found |
| 4 | ambiguous, see the options in the error |
| 5 | network, or GitHub's rate limit (see [the token](settings.md#github-token)) |

Errors carry a code, the same as in the interface, for example:

```json
{"error":{"code":"ambiguous_asset","message":"…","version":"v1.0","candidates":[{"name":"App-1.0-x86_64.AppImage","size":98765432},{"name":"App-1.0-x86_64-lite.AppImage","size":54321098}]}}
```

## Typical flows

```bash
# Find and install an app
laden search "markdown editor" --json
laden install marktext --json

# Keep everything up to date
laden list --updates --json
laden update --json

# Take an AppImage you downloaded under management
laden scan --json
laden adopt ~/Downloads/Some-App-2.1.0-x86_64.AppImage --repo owner/some-app
```
