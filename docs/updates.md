---
description: >-
  Updates in Imageladen: the daily check, the update mode of each app (automatic, notify, manual), switching to
  an older version, pinning, and how Imageladen updates itself.
---

# Updates and versions

![Installed apps with an update](screenshot-installed.png#only-light){ width="1440" height="900" loading="lazy" }
![Installed apps with an update](screenshot-installed-dark.png#only-dark){ width="1440" height="900" loading="lazy" }

*What's new* beside a waiting update shows the notes of every release between your version and the newest. While
an update runs, *Cancel* stops it; what arrived is kept for the next try.

## Update modes

Each app has a mode, set next to it on the *Installed* page or with `laden mode <app> <mode>`:

| Mode | What the daily check does |
|---|---|
| Automatic | installs the update and tells you afterwards |
| Notify | tells you that an update is there |
| Manual | nothing; you update when you choose |

New apps start with the mode chosen in the [settings](settings.md) (Automatic unless you change it). *Update* and
*Update all* on the *Installed* page, or `laden update`, install updates whatever the mode.

An update never replaces the running file: the new version goes next to it and the start menu entry switches to
it. Imageladen keeps the current and the previous version on disk and deletes older ones; a pinned version always
stays. *Installed* shows how much space each app takes; *Delete earlier versions* in its menu, or `laden clean`, deletes
the previous version too. It can still be downloaded again.

When an app does not start soon after an update, its *Open* button offers the version before. Going back also pins
it, so the next check does not bring the broken version again; unpin it in *Switch version* once a fixed one is out.

## Projects that keep one release

Some projects publish every build under the same name, such as `continuous` or `nightly`. Imageladen tells the builds
apart by their SHA-256: when the file was replaced, that is an update like any other, shown as `continuous+3f2a91c0`,
and the build before stays on disk. The app follows that name; to change to a numbered release choose it in *Switch
version*.

## Smaller downloads

Many projects publish a `.zsync` file beside their AppImage. With it Imageladen downloads only the parts of a new
version that the installed one does not have and copies the rest; the result is checked against GitHub's SHA-256 like
any download. How much that saves depends on how the project builds its AppImage. Without the file, or when too
little fits, the whole AppImage is downloaded.

## Several files in one release

Some projects publish more than one AppImage for the same machine, for example a normal and an optimised (`-pgo`)
build. Imageladen takes the same kind of file you had: the one chosen before, or the one named like the installed
file. When nothing tells, *Update* asks which file to take, with the size of each, and remembers the choice for
later updates. The daily check never guesses: if the remembered kind of file is gone from a release, it leaves the
app as it is and asks you in a notification. On the command line:

```bash
laden update eglantine --asset eglantine_v1.2.0_linux-x86_64-pgo.AppImage
```

## The daily check

Once a day a systemd user timer runs `laden update --scheduled`, also while the interface is closed. If the
computer was off, it catches up after the next start. You get a desktop notification for what it did, in the
language of your desktop; both the check and the notifications can be switched off in the settings.

Opening the *Installed* page checks too, at most once a day; *Check for updates* checks now.

## Switching version and pinning

*Switch version* lists every release. A version still on disk is active at once, without a download; older ones
are downloaded again. *Pin* keeps an app on its version: no update touches it until you lift the pin, and the
list still tells you when a newer version is out.

![Switch version](screenshot-versions.png#only-light){ width="1440" height="900" loading="lazy" }
![Switch version](screenshot-versions-dark.png#only-dark){ width="1440" height="900" loading="lazy" }

```bash
laden version kapitaen v1.1.0 --pin
laden version kapitaen v1.2.0 --unpin
```

## Imageladen updates itself

Imageladen is one of the installed apps and updates from its own releases, by the same rules: its mode decides
what the daily check does. The command `laden` and the timer follow the active version.

The foot of the sidebar shows the running version. When a newer release is out, *Update to …* installs it right
there; once it is installed, *Restart to use …* starts the new version in a new window and closes the old one.

## GitHub's limit

Without a token GitHub answers 60 requests an hour. Imageladen spends them carefully: a detail page costs at most
one, and the daily check reads each project's release feed first, which costs none. With many apps, a
[token in the settings](settings.md#github-token) raises the limit to 5,000.

When the daily check finds no network, it tries again every ten minutes, six times at most.
