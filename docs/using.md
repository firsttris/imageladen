---
description: >-
  Find and install AppImages with Imageladen, add any GitHub project, adopt the ones you already downloaded and
  restrict an app's access to your files.
---

# Using Imageladen

Find an app, read about it, install it with one click. Apps outside the catalog and AppImages you already have
work too.

## Discover and search

*Discover* shows the app of the week, two collections that change weekly, and tabs for trending, popular, new and
updated apps. A category on the left lists all its apps, as cards or as a list (toggle beside the sort).

To search, press `/` or Ctrl+K on any page. Names, descriptions and repositories are searched on your computer,
so results are instant; a typo ("obsidain") or a common German word ("Musik") still finds the app.

## The detail page

The description is the project's README from GitHub. Click a picture to see it large; arrows and arrow keys move
on. The facts on the right help you judge the app:

- where it comes from, its GitHub stars, last release and license;
- the download size and whether GitHub publishes a checksum (*Look up the size*; with a GitHub token it shows by
  itself);
- *Unofficial*: not made by those whose service or app it is for.

The tab *Releases* lists the newest 20 releases with their notes.

![The detail page of an app](screenshot-detail.png#only-light){ width="1440" height="900" loading="lazy" }
![The detail page of an app](screenshot-detail-dark.png#only-dark){ width="1440" height="900" loading="lazy" }

## Installing and opening

*Install* downloads the AppImage for your machine from the newest release, checks it against GitHub's checksum
and adds a start menu entry with the app's icon. You can cancel, and an interrupted download continues where it
stopped.

If a release has several AppImages for your machine, *Install* asks which one (on the command line: `--asset`)
and remembers it for updates.

Start the app with *Open* or from your start menu. Its page also updates and removes it.

## Restricting an app

An AppImage may read and change all your files, like you. To limit that, choose *Restrict access to files* in the
app's menu on the *Installed* page (or run `laden sandbox <id> on`). From its next start, however you start it,
the app has a home folder of its own.

- It sees only *Downloads* and the files you open with it; network, screen, sound and graphics card stay.
- It needs [bubblewrap](https://github.com/containers/bubblewrap) (`bwrap`, usually the package `bubblewrap`).
  Ubuntu since 24.04 may not let it work; Imageladen then says so and changes nothing.
- The app starts as if new: its settings are in `~/.local/share/imageladen/sandbox/<id>/home`. The folder stays
  when you lift the restriction or remove the app; delete it yourself.
- Notifications, tray icons and logins through the browser may not work, and the app starts more slowly.

> [!WARNING]
> This protects your files but is no complete isolation: under X11 every app can read the keyboard and other
> windows.

## Add from GitHub

For apps outside the catalog, click *+ Add from GitHub* or paste a GitHub link into the search. You see the
AppImages of the newest release, the stars and whether there is a README. Such an app updates like any other.

> [!WARNING]
> An app from outside the catalog has been checked by nobody. Install only what you trust.

Did you adopt one of its releases before, without a repository? Imageladen recognises the file by its SHA-256,
even if renamed, and says so. Instead of installing a second app, it connects the adopted one to the repository;
the newest release comes as an update, and the old version stays on disk.

![Add from GitHub](screenshot-add-github.png#only-light){ width="1440" height="900" loading="lazy" }
![Add from GitHub](screenshot-add-github-dark.png#only-dark){ width="1440" height="900" loading="lazy" }

## Adopting AppImages you already have

The *Installed* page finds unmanaged AppImages in `~/Applications`, `~/AppImages`, `~/Downloads` and
[folders you add](settings.md#folders-to-scan). *Review and adopt* moves each to `<install folder>/<app>/` and
adds a start menu entry.

- **Updates** work when the repository is known, from the AppImage's update information or the catalog.
- **Version:** the release with the same SHA-256, else taken from the file name or the AppImage.
- **Incomplete files** (broken download) are marked and cannot be adopted: download them again.
- **Copies** of an installed app (same SHA-256, for example in Gear Lever's folder) are marked and left where
  they are, for you to delete.

You can also open any AppImage with *Open with* → Imageladen in your file manager. For a double click to do that,
switch on [Open AppImages with Imageladen](settings.md#opening-appimage-files); *Discover* asks once.
