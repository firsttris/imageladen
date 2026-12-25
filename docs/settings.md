---
description: >-
  The settings of Imageladen: a GitHub token, the update mode of new apps, the install folder, the folders to scan for AppImages,
  notifications, the daily update check, the own window, language and colours, and opening AppImage files; in the interface and with laden settings.
---

# Settings

The settings page is linked at the bottom of the navigation; `laden settings` shows and changes the same values.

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

Optional. A token raises GitHub's limit from 60 to 5,000 requests an hour, which matters with many installed
apps. A [fine-grained token](https://github.com/settings/personal-access-tokens/new) with read access to public
repositories and no other permission is enough. Imageladen stores it on your computer and never shows it again;
`IMAGELADEN_GITHUB_TOKEN` in the environment takes precedence over it.
A token GitHub does not accept is not stored. When a stored one expires or is revoked, the settings say so, and
Imageladen goes on without it.

## Install folder

New apps go here, each into a folder of its own (`~/Applications/<app>/` by default). Apps already installed
stay where they are, also when they update; Imageladen itself always stays in `~/Applications/imageladen/`.

## Folders to scan

Besides `~/Applications`, which is always looked at, Imageladen looks for AppImages at the top level of these
folders: `~/AppImages`, where Gear Lever keeps them, and `~/Downloads` to begin with. Remove a folder with its
button, or type a path such as `~/Software` and add it. *Installed* says where it looked and links here.

## Your apps on another computer

*Save list* writes the list of your apps to a file, *Load list* on another computer installs the ones missing there,
each with its update mode and pin. The apps' own data is not part of it, and neither are apps for which no repository
is known. On the command line: `laden export my-apps.json` and `laden import my-apps.json`.

## Own window

Imageladen opens in a window of its own through the app mode of Chrome, Chromium, Edge or Brave, installed or as a
Flatpak, with a browser profile of its own. Without one of them, or with this setting off, it opens as a tab of
your default browser. The change applies from the next start.

## Opening AppImage files

Imageladen is always listed under *Open with* for AppImage files. With this setting on it is also what a double
click opens: the adopt dialog for that file. It puts Imageladen first for both AppImage types in
`~/.config/mimeapps.list` (and in your desktop's own list, such as `kde-mimeapps.list`, when that one names them),
and keeps the app chosen before behind it; switching off takes Imageladen out again, and that app opens AppImages
as before. Discover asks once; the switch appears once Imageladen has been started from its AppImage.

