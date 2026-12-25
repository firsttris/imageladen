---
description: >-
  Using Imageladen: browse and search the catalog, read an app's README, install it, open it, add any GitHub
  project with an AppImage and adopt AppImages you downloaded before.
---

# Using Imageladen

## Discover and search

*Discover* shows the app of the week, two collections that change every week and, as tabs, the trending, popular, new and updated apps,
each with what it does, its category and its stars; the categories on the left list everything in a category, as a grid of cards or as a list (the toggle beside the sort). Type into the search (`/` or Ctrl+K leads there from every page) to look through names, descriptions and repositories (a slip such as "obsidain" and common German words such as "Musik" find their apps too); it runs on
your computer, so it is instant.

## The detail page

An app's page shows its project's README straight from GitHub, with the README's pictures as screenshots;
click one to see it large, and use the arrows or the arrow keys to go through them. The
facts on the right help you judge an app: where it comes from, its stars on GitHub, its last release and its
license, and, on *Look up the size*, how large the download is and whether GitHub publishes a checksum for it.
With a GitHub token in the settings the size shows by itself. *Unofficial* marks apps not made by those whose service or
app they are for. The tab *Releases* lists every release with its notes and files.

![The detail page of an app](screenshot-detail.png#only-light){ width="1440" height="900" loading="lazy" }
![The detail page of an app](screenshot-detail-dark.png#only-dark){ width="1440" height="900" loading="lazy" }

## Installing and opening

*Install* downloads the AppImage for your machine from the newest release, checks it against the checksum GitHub
publishes, and adds the app to your start menu with its own icon. The progress shows in the button; you can
cancel it, and an interrupted download continues where it stopped.

When a release offers more than one AppImage for your machine, *Install* asks which file to take, with the size
of each; on the command line, `--asset` settles it. Imageladen remembers the choice for the app's updates.

*Open* starts the app; it also appears in your start menu like any other application. An installed app's page also
updates and removes it, and it is marked *Installed* wherever the catalog lists it.

## Restricting an app

An AppImage may do what you may do: read and change all of your files. *Restrict access to files* in the app's menu on
the *Installed* page (or `laden sandbox <id> on`) starts it with a home folder of its own instead. Of your files it then
sees only *Downloads* and those you open with it; it keeps network, screen, sound and the graphics card. It applies
from the app's next start, from the start menu as from Imageladen.

- It needs [bubblewrap](https://github.com/containers/bubblewrap) (`bwrap`), which most distributions have as the
  package `bubblewrap`. Ubuntu since 24.04 may not let it work; Imageladen then says so and changes nothing.
- The app starts as if new, as its settings are in its own folder, `~/.local/share/imageladen/sandbox/<id>/home`. The
  folder stays when you allow the access again or remove the app; delete it yourself when you don't need it.
- Notifications, tray icons and logins through the browser may not work, and the app starts more slowly.
- It protects your files and is no complete isolation: under X11 every app can read the keyboard and other windows.

## Add from GitHub

Not every AppImage is in the catalog. *+ Add from GitHub* (or pasting a GitHub link into the search) checks a
repository's newest release for an AppImage and shows what it found: the files for your machine, the stars and
whether the project has a README. An app added this way updates like a catalog app.

When you adopted one of the repository's releases before, without a repository, Imageladen recognises the file
by its SHA-256, which GitHub publishes for every release file (also when the file has been renamed since). It
then installs no second app: the adopted one gets the repository, its file is named after its release, and the
newest release comes as an update, with the old version kept on disk to switch back to. The dialog says so.

![Add from GitHub](screenshot-add-github.png#only-light){ width="1440" height="900" loading="lazy" }
![Add from GitHub](screenshot-add-github-dark.png#only-dark){ width="1440" height="900" loading="lazy" }

> [!WARNING]
> An app from outside the catalog has been checked by nobody. Install only what you trust.

## Adopting AppImages you already have

AppImages in `~/Applications`, `~/AppImages`, `~/Downloads` and the folders you add in the settings that Imageladen does not manage yet show up on the *Installed*
page. *Review and adopt* takes them under management: each moves to `~/Applications/<app>/`, gets a start menu
entry and, when its repository is known (from the update information inside the AppImage or the catalog),
updates. With a known repository the version is the release whose file has the same SHA-256, where GitHub
lists one, else the version in the file name or inside the AppImage. Which folders are looked at is a
[setting](settings.md).

A file whose end is missing, as after a download that broke off, is marked and cannot be adopted: download it again.

A file that is the same as an installed app (same SHA-256, for example a second copy under another name in
Gear Lever's folder) is not adopted a second time: the dialog marks it, and it stays where it is for you to
delete.

You can also open any AppImage with Imageladen from your file manager (*Open with*): the adopt dialog opens for
it. To make that what a double click does, switch on [Open AppImages with Imageladen](settings.md#opening-appimage-files);
Discover asks once.
