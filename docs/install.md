---
description: >-
  Install Imageladen: download the AppImage, make it executable, start it. It sets itself up under
  ~/Applications with a start menu entry, the command laden and a daily update check.
---

# Install

Imageladen is an AppImage itself and runs on any recent Linux desktop, x86_64 or aarch64 (ARM). It is
in beta: ready to try, but until 1.0 features and settings can still change.

1. Download `Imageladen-<version>-x86_64.AppImage` (or `-aarch64` on ARM) from the
   [newest release](https://github.com/firsttris/imageladen/releases/latest).
2. Make it executable: in the file manager under *Properties → Permissions*, or in a terminal:

    ```bash
    chmod +x ~/Downloads/Imageladen-*.AppImage
    ```

3. Start it with a double click, or from the terminal.

The interface opens in a window of its own when Chrome, Chromium, Edge or Brave is on your computer (also as a
Flatpak), otherwise as a tab of your browser. Imageladen runs as a small local service at `127.0.0.1`, and only
that window can reach it, through a key that changes with every start. When you close the window, the service
ends by itself after a few minutes.

## What the first start does

On the first start Imageladen sets itself up like any app it installs:

- the AppImage moves to `~/Applications/imageladen/`, and the downloaded file is gone from `~/Downloads`;
- a start menu entry "Imageladen", with the actions *Check for updates* and *Installed apps*;
- it opens AppImages: choose *Open with Imageladen* on a downloaded AppImage to take it under management;
- the command `laden` in `~/.local/bin` (only when nothing else has that name), see [Command line](command-line.md);
- the daily update check, a systemd user timer (see [Updates](updates.md#the-daily-check)).

From then on Imageladen appears in its own list of installed apps and updates itself from its releases.

To set it up without opening the browser, for example over SSH or in a script:

```bash
./Imageladen-*-x86_64.AppImage setup
```

> [!NOTE]
> AppImages need FUSE 2 (`libfuse2`, `fuse2` or `fuse` depending on the distribution) to start. Most desktop
> distributions have it; Ubuntu 22.04 and newer need `sudo apt install libfuse2`. Without it Imageladen
> offers to start an app unpacked, see [Troubleshooting](troubleshooting.md#an-app-does-not-start).

## Where things go

| What | Where |
|---|---|
| Apps, one folder each | `~/Applications/<app>/<version>.AppImage` |
| Start menu entries | `~/.local/share/applications/imageladen-<app>.desktop` |
| Icons | `~/.local/share/icons/hicolor/…/imageladen-<app>.png` |
| Database, logs, caches | `~/.local/share/imageladen/` |
| The command `laden` | `~/.local/bin/laden` |
| The daily check | `~/.config/systemd/user/imageladen-update.{timer,service}` |

Everything is for your user only; Imageladen never asks for root.

## Removing

Remove apps one by one on the *Installed* page or with `laden remove <app>`: that deletes their files, start
menu entries and icons. To remove Imageladen itself, switch off the daily check in the settings, then run
`laden remove imageladen`; the apps it installed stay where they are and keep working.
