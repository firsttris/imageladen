---
title: An app store for AppImages
description: >-
  Imageladen finds, installs and updates AppImages on Linux: a catalog with the projects' READMEs, one-click
  installs with a start menu entry, automatic updates and the newest 20 releases one click away.
hide:
  - navigation
  - toc
---

<!-- The page to pass on: what Imageladen does, in pictures. The pictures come from bun run docs:screenshots
     (development.md); the details are on the linked pages. -->

<div class="showcase-hero" markdown>

<p class="showcase-kicker">App store for AppImages</p>

# Apps for Linux, from the people who make them.

<p class="showcase-claim">Imageladen finds AppImages, shows the project's own README, installs with one click and
keeps every app up to date. Straight from the projects' GitHub releases, for your user only, no root needed.</p>

[Install](install.md){ .md-button .md-button--primary } [Try the demo](https://firsttris.github.io/imageladen/){ .md-button } [Source on GitHub](https://github.com/firsttris/imageladen){ .md-button }

</div>

<div class="showcase-shot" markdown>
![Discover in Imageladen: the app of the week, a collection and the top charts](screenshot-discover.png#only-light){ width="1440" height="900" }
![Discover in Imageladen: the app of the week, a collection and the top charts](screenshot-discover-dark.png#only-dark){ width="1440" height="900" }
</div>

<div class="showcase-feature" markdown>
<div markdown>
<span class="showcase-kicker">Detail page</span>

## The project's README is the description

No store texts: Imageladen shows the README from the repository, its pictures as screenshots and the facts that
help you trust an app, such as stars, the last release and the license. Installing takes one click and puts the
app in your start menu.

[Using Imageladen](using.md)
</div>
<div class="showcase-shot" markdown>
![The detail page of an app with its screenshots, the README from GitHub and the trust facts](screenshot-detail.png#only-light){ width="1440" height="900" loading="lazy" }
![The detail page of an app with its screenshots, the README from GitHub and the trust facts](screenshot-detail-dark.png#only-dark){ width="1440" height="900" loading="lazy" }
</div>
</div>

<div class="showcase-feature showcase-feature--flip" markdown>
<div markdown>
<span class="showcase-kicker">Updates</span>

## Up to date without thinking about it

Imageladen checks once a day. Per app you choose: install updates by themselves, only tell you, or leave it to
you. An update never replaces the running file; the new version goes next to it.

[Updates and versions](updates.md)
</div>
<div class="showcase-shot" markdown>
![Installed apps with an update waiting and the update mode of each app](screenshot-installed.png#only-light){ width="1440" height="900" loading="lazy" }
![Installed apps with an update waiting and the update mode of each app](screenshot-installed-dark.png#only-dark){ width="1440" height="900" loading="lazy" }
</div>
</div>

<div class="showcase-feature" markdown>
<div markdown>
<span class="showcase-kicker">Versions</span>

## Back to the version that worked

The previous version stays on disk, so switching back takes a second. The newest 20 releases are one click away, and a
pin keeps an app on a version until you lift it.

[Switching and pinning](updates.md#switching-version-and-pinning)
</div>
<div class="showcase-shot" markdown>
![The dialog to switch version: versions on disk at once, older ones downloaded again, with a pin](screenshot-versions.png#only-light){ width="1440" height="900" loading="lazy" }
![The dialog to switch version: versions on disk at once, older ones downloaded again, with a pin](screenshot-versions-dark.png#only-dark){ width="1440" height="900" loading="lazy" }
</div>
</div>

<div class="showcase-feature showcase-feature--flip" markdown>
<div markdown>
<span class="showcase-kicker">Beyond the catalog</span>

## Any GitHub project with an AppImage

Paste a GitHub link and Imageladen checks the newest release for an AppImage. AppImages you downloaded before
are found in your downloads and taken under management, with updates where the repository is known.

[Adding from GitHub and adopting](using.md#add-from-github)
</div>
<div class="showcase-shot" markdown>
![Add from GitHub: the repository's newest release with its AppImage, ready to install](screenshot-add-github.png#only-light){ width="1440" height="900" loading="lazy" }
![Add from GitHub: the repository's newest release with its AppImage, ready to install](screenshot-add-github-dark.png#only-dark){ width="1440" height="900" loading="lazy" }
</div>
</div>

<div class="showcase-cards" markdown>
<div markdown>
**Your user, your files**

Apps go to `~/Applications`, entries to your start menu. No root, no account; a daily timer is all that runs in the background.
</div>
<div markdown>
**A command line for agents**

`laden` does all the interface does, with `--json`, fixed exit codes and never a prompt.
</div>
<div markdown>
**Only GitHub**

Imageladen itself talks only to GitHub, where its catalog lives too. A README's pictures can come from other sites. No tracking.
</div>
</div>
