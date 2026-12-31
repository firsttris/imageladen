---
description: >-
  Install Imageladen: download the AppImage, make it executable, start it. It adds a start menu entry, the
  command laden and a daily update check.
---

# Install

Imageladen is an AppImage itself and runs on any recent Linux desktop, x86_64 or aarch64 (ARM). It is in beta:
until 1.0, features and settings can still change.

1. Download `Imageladen-<version>-x86_64.AppImage` (or `-aarch64` on ARM) from the
   [newest release](https://github.com/firsttris/imageladen/releases/latest).
2. Make it executable: in the file manager under *Properties → Permissions*, or in a terminal:

    ```bash
    chmod +x ~/Downloads/Imageladen-*.AppImage
    ```

3. Start it with a double click, or from the terminal.

With Chrome, Chromium, Edge or Brave installed (also as a Flatpak), the interface opens in a window of its own,
otherwise as a browser tab. It runs as a local service at `127.0.0.1` that only this window can reach, with a new
key at every start, and ends a few minutes after you close the window.

## What the first start does

- moves the AppImage from `~/Downloads` to `~/Applications/imageladen/`;
- adds the start menu entry "Imageladen", with the actions *Check for updates* and *Installed apps*;
- offers *Open with Imageladen* for AppImages, to take a downloaded one under management;
- links the command `laden` into `~/.local/bin` (unless something else has that name), see [Command line](command-line.md);
- switches on the [daily update check](updates.md#the-daily-check), a systemd user timer.

Imageladen then shows in its own list of installed apps and updates itself.

To set it up without opening the browser, for example over SSH or in a script:

```bash
./Imageladen-*-x86_64.AppImage setup
```

> [!NOTE]
> Many AppImages need FUSE 2 (`libfuse2`, `fuse2` or `fuse`, depending on the distribution) to start; Ubuntu 22.04
> and newer need `sudo apt install libfuse2`. Imageladen itself needs only `fusermount`, and offers to start such
> an app unpacked, see [Troubleshooting](troubleshooting.md#an-app-does-not-start).

## Where things go

Everything is for your user only; Imageladen never asks for root.

| What | Where |
|---|---|
| Apps, one folder each | `~/Applications/<app>/<version>.AppImage` |
| Start menu entries | `~/.local/share/applications/imageladen-<app>.desktop` |
| Icons | `~/.local/share/icons/hicolor/…/imageladen-<app>.png` or `.svg` |
| Database, logs, caches | `~/.local/share/imageladen/` |
| The command `laden` | `~/.local/bin/laden` |
| The daily check | `~/.config/systemd/user/imageladen-update.{timer,service}` |

## Removing

- **An app:** on the *Installed* page or with `laden remove <app>`. Its files, start menu entry and icons are deleted.
- **Imageladen:** switch off the daily check in the settings, then run `laden remove imageladen`. The apps it
  installed stay and keep working.
