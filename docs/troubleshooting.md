---
description: >-
  Troubleshooting Imageladen: an app does not start (FUSE), GitHub's rate limit, the daily check does not run,
  laden is not found, and where the logs are.
---

# Troubleshooting

## An app does not start

AppImages mount themselves with FUSE 2. Without it, *Open* says that FUSE is missing and offers *Start unpacked*,
which unpacks the app to a temporary folder and runs it from there: slower to start, otherwise the same. For a
lasting fix install FUSE 2:

| Distribution | Package |
|---|---|
| Ubuntu 22.04 and newer, Debian 12 and newer | `sudo apt install libfuse2` (Ubuntu 24.04: `libfuse2t64`) |
| Fedora | `sudo dnf install fuse fuse-libs` |
| Arch Linux | `sudo pacman -S fuse2` |
| openSUSE | `sudo zypper install libfuse2` |

When an app fails for another reason, its output since the last start is in
`~/.local/share/imageladen/logs/<app>.log`. A log of more than 1 MB is cut to its end once a day.

## "GitHub's limit is reached"

Without a token GitHub allows 60 requests an hour from your address, shared with everything else on your network
that asks GitHub. Wait until the time shown, or add a [token in the settings](settings.md#github-token).

## The daily check does not run

```bash
systemctl --user status imageladen-update.timer
journalctl --user -u imageladen-update.service
```

When Imageladen was set up over SSH or in a container, there was no running user session: the timer is
enabled and starts with your next login. Without systemd there is no timer; run `laden update` yourself, or from
cron.

## `laden` is not found

`~/.local/bin` is on the PATH of most distributions once it exists, but only from the next login. If something
else is already called `laden` there, Imageladen leaves it alone; run the AppImage in
`~/Applications/imageladen/` directly instead.

## The interface does not open

`laden open` prints the address when it cannot start a browser; open it yourself. The service listens on
`127.0.0.1:47800`, or on a free port when that one is taken.

## It opens as a browser tab, not a window

The own window needs Chrome, Chromium, Edge or Brave, installed or as a Flatpak. Install one of them, or check
that the setting *Open Imageladen in its own window* is on; the change applies from the next start.
