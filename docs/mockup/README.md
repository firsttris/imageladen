# Mockup

Source files of the design mockup (seven screens, dark shadcn/zinc look). They are a layout and
wording reference for the UI, not code to reuse: each `*.dc.html` file is a design-canvas component
and does not run on its own. Read the markup inside `<x-dc>` for structure, spacing, colours and
texts; `canvas.json` lists the screens and their sizes.

| File | Screen |
|---|---|
| `Main.dc.html` | Discover: featured app, collections, top charts, recently updated |
| `Kategorie.dc.html` | Category and search results |
| `Detail.dc.html` | App detail: header, screenshot gallery, README, releases, trust facts |
| `Installiert.dc.html` | Installed apps and updates |
| `Hinzufuegen.dc.html` | Dialog: add from GitHub |
| `Installation.dc.html` | States while installing |
| `Versionen.dc.html` | Dialog: switch version |

All app names, versions, star counts and sizes in the mockup are sample data.

The texts in the mockup are German: they show the German translation of the interface. English is
the base language of the app, so take the wording as a guide for `messages/de.json` and write the
English messages to match.
