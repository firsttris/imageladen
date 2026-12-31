---
description: >-
  How Imageladen keeps apps up to date: daily check, update mode per app, going back to an older version,
  pinning, and updating itself.
---

# Updates and versions

Imageladen checks once a day and keeps the previous version, so you can go back.

![Installed apps with an update](screenshot-installed.png#only-light){ width="1440" height="900" loading="lazy" }
![Installed apps with an update](screenshot-installed-dark.png#only-dark){ width="1440" height="900" loading="lazy" }

## Update modes

Set the mode next to each app on the *Installed* page, or with `laden mode <app> <mode>`:

| Mode | What the daily check does |
|---|---|
| Automatic | installs the update and tells you afterwards |
| Notify | tells you that an update is there |
| Manual | nothing; you update when you choose |

New apps get the mode from the [settings](settings.md) (Automatic unless changed). *Update*, *Update all* and
`laden update` install updates whatever the mode.

- *What's new* beside a waiting update shows the release notes since your version.
- *Cancel* stops a running update. A full download continues next time; a partial one (`.zsync`) starts over.

## What stays on disk

The new version goes next to the old one, and the start menu entry switches to it. The current and the previous
version are kept, older ones deleted; pinned versions always stay.

*Installed* shows the space each app takes. *Delete earlier versions* in an app's menu, or `laden clean`, deletes
the previous version too; you can download it again.

If an app does not start soon after an update, *Open* offers the version before. Going back also pins it, so the
broken version does not return; unpin it in *Switch version* once a fix is out.

## Projects that keep one release

Some projects publish every build under one name, such as `continuous` or `nightly`. A replaced file (new
SHA-256) counts as an update, shown as `continuous+3f2a91c0`, and the build before stays on disk. To move to a
numbered release, choose it in *Switch version*.

## Smaller downloads

If a project publishes a `.zsync` file, only the changed parts are downloaded and the result is checked against
GitHub's SHA-256. Otherwise, or when too little matches, you get the whole AppImage.

## Several files in one release

If a release has several AppImages for your machine, for example a normal and an optimised (`-pgo`) build,
Imageladen takes the same kind you had. If it cannot tell, *Update* asks and remembers your choice. On the
command line:

```bash
laden update eglantine --asset eglantine_v1.2.0_linux-x86_64-pgo.AppImage
```

The daily check never guesses: if your kind of file is gone, it leaves the app and notifies you.

## The daily check

A systemd user timer runs `laden update --scheduled` once a day, also with the interface closed; if the computer
was off, after the next start. Desktop notifications tell you what it did. Check and notifications can be switched
off in the settings.

To check now, click *Check for updates*. Opening the *Installed* page also checks, at most once a day.

## Switching version and pinning

*Switch version* lists the newest 20 releases and the versions on disk. A version on disk is active at once,
others are downloaded. *Pin* keeps an app on its version until you lift it; you still see when a newer one is out.

![Switch version](screenshot-versions.png#only-light){ width="1440" height="900" loading="lazy" }
![Switch version](screenshot-versions-dark.png#only-dark){ width="1440" height="900" loading="lazy" }

```bash
laden version kapitaen v1.1.0 --pin
laden version kapitaen v1.2.0 --unpin
```

## Imageladen updates itself

Imageladen is one of your installed apps, so its update mode applies; `laden` and the timer follow the active
version. The foot of the sidebar shows the running version. *Update to …* installs a newer one, *Restart to use …*
opens it in a new window and closes the old one.

## GitHub's limit

Without a token GitHub answers 60 requests an hour, enough for browsing and the daily check. With many apps, add a
[token in the settings](settings.md#github-token) for 5,000.

Without a network, the daily check retries every ten minutes, up to five times.
