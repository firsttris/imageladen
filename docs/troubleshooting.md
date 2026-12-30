---
description: >-
  Fix common problems: an app does not start (FUSE), GitHub's limit, the daily check, laden not found, the
  interface does not open.
---

# Troubleshooting

## An app does not start

Many AppImages need FUSE 2. Without it, *Open* says so and offers *Start unpacked*, which runs the app from a
temporary folder: slower to start, otherwise the same. To fix it for good, install FUSE 2:

| Distribution | Package |
|---|---|
| Ubuntu 22.04 and newer, Debian 12 and newer | `sudo apt install libfuse2` (Ubuntu 24.04: `libfuse2t64`) |
| Fedora | `sudo dnf install fuse fuse-libs` |
| Arch Linux | `sudo pacman -S fuse2` |
| openSUSE | `sudo zypper install libfuse2` |

For other failures, start the app with *Open* and read `~/.local/share/imageladen/logs/<app>.log` (starts from the
start menu write no log). A log over 1 MB is cut to its end once a day.

## "GitHub's limit is reached"

The interface says *GitHub's request limit is used up*. Without a token GitHub allows 60 requests an hour from
your address, shared with everything else on your network. Wait until the time shown, or add a
[token in the settings](settings.md#github-token).

## The daily check does not run

```bash
systemctl --user status imageladen-update.timer
journalctl --user -u imageladen-update.service
```

Set up over SSH or in a container, without a running user session? The timer starts with your next login. Without
systemd there is no timer: run `laden update` yourself or from cron.

## `laden` is not found

Most distributions add `~/.local/bin` to the PATH only from the next login after it exists. If another `laden` is
already there, Imageladen leaves it alone; run the AppImage in `~/Applications/imageladen/` instead.

## The interface does not open

`laden open` prints the address if it cannot start a browser; open it yourself. The service listens on
`127.0.0.1:47800`, or a free port if that is taken.

## It opens as a browser tab, not a window

The own window needs Chrome, Chromium, Edge or Brave (installed or Flatpak), and the setting *Open Imageladen in
its own window* on. Applies from the next start.
