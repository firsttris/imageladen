---
description: >-
  All Imageladen settings with their defaults and laden commands: GitHub token, folders, updates, notifications,
  window, language.
---

# Settings

Open the settings at the bottom of the navigation, or use `laden settings` to show and change the same values.

![Settings](screenshot-settings.png#only-light){ width="1440" height="900" loading="lazy" }
![Settings](screenshot-settings-dark.png#only-dark){ width="1440" height="900" loading="lazy" }

| Setting | Default | Command line |
|---|---|---|
| GitHub token | none | `laden settings set github-token <token>`, `unset github-token` |
| Update mode for new apps | Automatic | `laden settings set default-mode auto\|notify\|manual` |
| Install folder | `~/Applications` | `laden settings set install-folder ~/Software` |
| Folders to scan | `~/AppImages`, `~/Downloads` | `laden settings set scan-folders ~/Downloads:~/Software` |
| Notifications after the daily check | on | `laden settings set notifications on\|off` |
| Daily update check | on after the first start | `laden settings set daily-check on\|off` |
| Open in its own window | on | `laden settings set own-window on\|off` |
| Language of the interface and the notifications | the system's | `laden settings set language en\|de\|system` |
| Colours | the system's | `laden settings set theme light\|dark\|system` |
| Open AppImages with Imageladen | off | `laden settings set open-appimages on\|off` |

## GitHub token

Optional. It raises GitHub's limit from 60 to 5,000 requests an hour, which matters with many apps. A
[fine-grained token](https://github.com/settings/personal-access-tokens/new) with read access to public
repositories and no other permission is enough.

- It stays on your computer and is never shown again.
- `IMAGELADEN_GITHUB_TOKEN` in the environment takes precedence.
- A token GitHub rejects is not stored. If it later expires or is revoked, the settings say so and Imageladen
  goes on without it.

## Install folder

New apps go here, each in its own folder. Installed apps stay where they are, also when updating; Imageladen
itself always stays in `~/Applications/imageladen/`.

## Folders to scan

Imageladen looks for AppImages directly in these folders (`~/AppImages` is where Gear Lever keeps them), and
always in `~/Applications`, the install folder and the folders directly inside those two. Remove a folder with its button, or
type a path and add it. *Installed* says where it looked.

## Your apps on another computer

*Save list* writes your apps to a file; *Load list* on the other computer installs the missing ones, with update
mode and pin. On the command line: `laden export my-apps.json` and `laden import my-apps.json`.

The apps' own data is not included, nor are apps without a known repository.

## Own window

Imageladen uses the app mode of Chrome, Chromium, Edge or Brave (installed or Flatpak), with its own browser
profile. Without one, or with this off, it opens as a tab of your default browser. Applies from the next start.

## Opening AppImage files

Imageladen is always under *Open with* for AppImages. With this on, a double click opens it too, showing the
adopt dialog for that file.

- It becomes the first app for both AppImage types in `~/.config/mimeapps.list` (and in your desktop's own list,
  such as `kde-mimeapps.list`, if that names them).
- Switching off gives AppImages back to the app used before.
- The switch appears once Imageladen has been started from its AppImage; *Discover* asks once.
