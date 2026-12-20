# Imageladen: AppImage-Store

Ein App-Store für AppImages: stöbern, die README des GitHub-Projekts als Beschreibung lesen, mit einem Klick installieren. Die App legt den Startmenü-Eintrag an, hält alles aktuell, kann auf ältere Versionen zurückspringen und räumt beim Entfernen wieder auf.

Mockup: Quelldateien unter [`docs/mockup/`](mockup/), Original unter https://claude.ai/artifact/A1DCVkt3eYkmrZdjCepKA1 (privat)

## Sprache

Imageladen ist ein internationales Projekt. Alles im Repo ist auf Englisch:

- Code, Bezeichner und Kommentare
- README, Doku und CLAUDE.md
- Commits, Pull Requests und Issues
- Ausgaben der Kommandozeile und Fehlercodes

Deutsch gibt es nur als Übersetzung der Oberfläche (`messages/de.json`), neben Englisch als Basissprache.

Dieser Plan ist das einzige deutsche Dokument und ein Arbeitspapier. Bei der Umsetzung wird er als Erstes ins Englische übertragen, danach gibt es keine deutschen Dokumente mehr im Repo.

## Name

- **Projekt und Repo:** Imageladen (ein Wort). So heißt es auf GitHub, in der README und in der Doku.
- **In der App:** ebenfalls Imageladen, im Startmenü, im Fenstertitel und im Logo.
- **Befehl:** `laden`, weil er kurz ist und sich als Satz liest (`laden install bruno`).
- **Technische Namen:** `imageladen` für Datenordner, Datenbank und das Präfix der Startmenü-Einträge.

Die Doppelbedeutung: der Laden als Geschäft und das Laden einer App.

## Ziele und Abgrenzung

**Im ersten Wurf**
- Katalog mit Suche und Kategorien
- Detailseite mit README, Screenshots aus der README, Releases
- Installieren, Entfernen, Startmenü-Eintrag mit Icon
- Updates (automatisch, manuell, gepinnt), Version wechseln
- „Von GitHub hinzufügen“ für Apps außerhalb des Katalogs
- Vorhandene AppImages übernehmen

**Bewusst nicht im ersten Wurf**
- Apps ohne GitHub-Repo (rund 325 AM-Einträge mit eigener Website oder GitLab)
- Automatisches Durchsuchen von GitHub nach neuen AppImages
- Sandbox pro App, Steam-Integration, zsync-Delta-Updates
- Andere Architekturen als x86_64

## Architektur

Ein lokaler Dienst in TypeScript auf Bun: ein Hono-Server mit REST-API, der zugleich die Oberfläche als fertig gebaute Single-Page-App ausliefert. Er liefert die Oberfläche auf `127.0.0.1` aus und erledigt alles am Dateisystem. Kein Tauri, kein Electron.

```
Browser (App-Modus)  ──REST/SSE──>  Bun-Dienst  ──>  ~/Applications, ~/.local/share
                                        │
                                        ├──>  catalog.json (eigenes Repo, nachts gebaut)
                                        └──>  GitHub-API (README, Releases)
```

- **Start:** Der `.desktop`-Eintrag startet den Dienst und öffnet die Oberfläche, bevorzugt im App-Modus von Brave oder Chrome (`--app=…`), sonst im Standardbrowser.
- **Lebenszyklus:** Der Dienst beendet sich nach 10 Minuten ohne offene Oberfläche und ohne laufenden Download.
- **Hintergrund-Updates:** Ein systemd-User-Timer ruft täglich `laden update` auf.
- **Auslieferung:** `bun build --compile` erzeugt ein Binary, verpackt als AppImage. Die App verwaltet und aktualisiert sich damit selbst.
- **Sicherheit:** Bindung nur an `127.0.0.1`, zufälliges Token pro Start, das in der Start-URL steht und bei jedem Aufruf geprüft wird. Prüfung des `Origin`-Headers. Ohne das könnte jede Webseite Installationen auslösen.

Spätere Option: Eine Tauri-Hülle kann dieselbe Oberfläche in einem eigenen Fenster anzeigen und dieselbe API benutzen, ohne dass sich am Kern etwas ändert.

## Stack

Nach `tech-stack.md` in `firsttris/workflows`, jeweils die bevorzugte Wahl.

| Bereich | Wahl |
|---|---|
| Sprache und Laufzeit | TypeScript strict auf Bun, ein Binary mit `bun build --compile` |
| Server | Hono mit REST-API, Eingaben über den Zod-Validator, Fortschritt über Server-Sent Events |
| Anbindung | typisierter Hono-Client (`hc`) in der Oberfläche, dünne `queryOptions` für TanStack Query. Kein tRPC |
| Oberfläche | Single-Page-App mit Vite: React, TanStack Router (dateibasiert), TanStack Query. Kein Server-Rendering |
| Lange Listen | TanStack Virtual für Katalog und Suchergebnisse (über 10.000 Einträge) |
| Formulare | einfache kontrollierte Eingaben |
| Komponenten | shadcn/ui-Stil: eigene Komponenten im Repo auf Radix, Varianten mit `class-variance-authority` |
| CSS | Tailwind CSS 4, Design-Tokens als CSS-Variablen, hell und dunkel |
| Icons | `lucide-react` |
| Validierung | Zod an jeder Grenze: `catalog.json`, GitHub-Antworten, Einstellungen, Eingaben der API |
| Datenbank | SQLite mit Drizzle, Migrationen eingecheckt und ins Binary eingebettet |
| Übersetzungen | Paraglide JS (siehe „Übersetzungen“) |
| Format und Lint | Biome |
| Build | Vite |
| Tests | Vitest, Playwright im offiziellen Playwright-Image mit `bun --bun playwright test` |
| Paketmanager | Bun, `bun.lock` eingecheckt |

### Abweichung vom Stack (gehört mit Begründung in die CLAUDE.md)

`tech-stack.md` sieht für Desktop-Apps Tauri 2 vor. Dieses Projekt weicht ab und ist ein lokaler Dienst mit Oberfläche im Browser, weil:
- die App nur unter Linux läuft und Tauri dort WebKitGTK braucht, mit dem es in anderen Projekten Probleme gab,
- kein Teil auf Geschwindigkeit angewiesen ist und so eine Sprache reicht,
- die Zeile „one binary with systemd units, when the app manages the host“ aus dem Abschnitt Delivery hier passt.

Zweite Abweichung: `tech-stack.md` bevorzugt TanStack Start. Hier ist es eine Vite-SPA mit Hono, weil Server-Rendering bei einer lokalen App nichts bringt, der Dienst wegen Kommandozeile und Timer ohnehin eigenständig ist und sich statische Dateien plus Hono ohne Umwege mit `bun build --compile` zu einem Binary bauen lassen. Die Stack-Datei nennt Hono für eine eigenständige API.

Zu prüfen in Schritt 1: das Einbetten der gebauten Oberfläche (`dist/`) ins Binary.

## Teil 1: Katalog-Build (eigenes Repo `imageladen-catalog`)

Läuft nachts in CI und veröffentlicht eine `catalog.json`. Die App lädt nur diese Datei.

**Quellen (am 19.12.2026 geprüft)**

| Quelle | Liefert | Umfang |
|---|---|---|
| `ivan-hc/AM`, `programs/x86_64-appimages` | Name und Beschreibung, Zeilenformat `◆ name : Beschreibung` | 10.726 Einträge |
| `ivan-hc/AM`, `programs/x86_64/<name>` | GitHub-Repo als `SITE="owner/repo"` am Skriptanfang | 10.819 von 11.144 Skripten |
| `AppImage/appimage.github.io`, `apps/*.md` | Kategorien aus der `.desktop`-Datei, teils Screenshots und Lizenz | 5.480 Einträge, 5.283 mit Kategorie, 5.050 mit GitHub-Link |
| `Portable-Linux-Apps/Portable-Linux-Apps.github.io`, `icons/<name>.png` | Icon pro AM-Eintrag, gleicher Name wie in der AM-Liste | 11.384 Dateien |
| GitHub-API | Topics, Sterne, Lizenz, Datum des letzten Release | pro Repo |

**Ablauf**
1. AM-Liste parsen, pro Eintrag `SITE` aus dem Skript lesen. Einträge ohne `owner/repo` überspringen.
2. Über das Repo mit AppImageHub abgleichen und die Kategorie übernehmen.
3. Für den Rest die GitHub-Topics über eine Zuordnungstabelle auf Kategorien abbilden, sonst „Sonstiges“.
4. Sterne, Lizenz und letztes Release ergänzen. Archivierte Repos und solche ohne Release mit AppImage markieren oder weglassen.
5. `catalog.json` und `featured.json` veröffentlichen (GitHub Pages oder Release-Asset).

**Icons**
- Im Katalog: aus dem Icon-Ordner des AM-Katalog-Repos, beim Build verkleinert und mit ausgeliefert. Ersatz in dieser Reihenfolge: Icon aus AppImageHub (5.265 Einträge haben eins), Avatar des GitHub-Projekts, Kachel mit Anfangsbuchstabe.
- Nach der Installation: das echte Icon aus dem AppImage, für Startmenü und die Liste „Installiert“.

**Screenshots**
- Erste Quelle sind die Bilder der README, zur Laufzeit geholt (Modul `github`). Badges, Logos und Kleinstbilder werden herausgefiltert.
- Zweite Quelle ist AppImageHub: 5.445 Einträge haben ein `screenshot.png`. Der Katalog-Build trägt dessen Adresse als `screenshot` in den Eintrag ein. Die Bilder zeigen meist nur das Fenster direkt nach dem Start und können alt sein, deshalb nur als Ersatz.
- Hat eine App aus beiden Quellen nichts, zeigt die Detailseite keine Galerie.
- Später möglich: Screenshot-Adressen aus den AppStream-Daten im AppImage (`usr/share/metainfo`), nach der Installation ausgelesen und in den Katalog zurückgespielt.

**Korrekturen von Hand**
`overrides.json` im Katalog-Repo, gepflegt per Pull Request. Pro App lassen sich Kategorie, Repo, Muster für die Asset-Auswahl, Icon und Screenshot überschreiben oder der Eintrag sperren. Ohne das lassen sich falsche Daten aus den Quellen nicht beheben.

**Umfang des Builds**
Rund 10.800 Repos einzeln abzufragen sprengt jedes Limit. Der Build fragt die Repo-Daten gebündelt über die GraphQL-API ab (viele Repos pro Anfrage, mit dem Token der CI) und aktualisiert pro Nacht nur Einträge, deren Daten älter als eine Woche sind. Den ersten Volllauf vorher an 500 Einträgen proben.

**Kategorien (feste Liste)**
Werkzeuge, Entwicklung, Spiele, Multimedia, Büro, Internet, Grafik, KI-Tools, Wissenschaft und Bildung, System, Sonstiges

**Format eines Eintrags**
```json
{
  "id": "bruno",
  "name": "Bruno",
  "summary": "Offener API-Client …",
  "repo": "usebruno/bruno",
  "category": "development",
  "stars": 0,
  "license": "MIT",
  "lastRelease": "2026-12-16",
  "icon": "https://…"
}
```

**Redaktionelle Inhalte:** `featured.json` im selben Repo enthält „App der Woche“ und die Sammlungen. Pflege per Pull Request. Die Top-Charts sortieren nach Sternen.

**Offen**
- Lizenz der AM-Daten klären und AM als Quelle nennen, bevor der Katalog öffentlich wird.
- Trefferquote des Abgleichs AM ↔ AppImageHub messen.

## Teil 2: Kern-Module

Alle ohne Oberfläche testbar.

| Modul | Aufgabe |
|---|---|
| `catalog` | `catalog.json` laden und cachen, Suche, Kategorien, Sortierung |
| `github` | README, Releases, Repo-Infos. Cache in SQLite mit ETag. Optionales Token. Relative Bild-Links auf `raw.githubusercontent.com` umschreiben. Bilder für die Galerie sammeln, Badges und Kleinstbilder herausfiltern |
| `assets` | Aus einem Release das passende `.AppImage` wählen: Architektur, keine Vorabversionen, keine `.zsync`-Dateien. Bei Mehrdeutigkeit alle Kandidaten zurückgeben |
| `installer` | Download mit Fortschritt und Fortsetzen, Prüfsumme falls angeboten, `chmod +x`, `.desktop` und Icon per `--appimage-extract` holen, Startmenü-Eintrag schreiben. Entfernen räumt Datei, Eintrag und Icon ab |
| `registry` | Installierte Apps: Quelle, Version, Modus, Pfade |
| `updater` | Abgleich mit Releases, Update einspielen, Version wechseln, alte Versionen aufräumen |
| `scanner` | Vorhandene AppImages in `~/Downloads` und `~/Applications` finden, eingebettete Update-Information lesen, Repo zuordnen |

**Ablage**
```
~/Applications/<id>/<version>.AppImage
~/.local/share/applications/imageladen-<id>.desktop
~/.local/share/icons/hicolor/…/imageladen-<id>.png
~/.local/share/imageladen/imageladen.db
```

Der Startmenü-Eintrag zeigt auf die aktive Version. Version wechseln heißt: `Exec` im Eintrag umstellen.

**Regel für alte Versionen:** Die aktuelle und die vorherige bleiben auf der Platte, gepinnte immer. Ältere werden bei Bedarf neu geladen.

**Fehlerfälle mit eigener Meldung**
- GitHub-Limit erreicht (Hinweis auf Token in den Einstellungen)
- Kein passendes Asset für diese Architektur
- Download abgebrochen (Teil bleibt erhalten, „Erneut versuchen“)
- Prüfsumme stimmt nicht (Datei wird verworfen)
- AppImage startet nicht wegen fehlendem libfuse2 (Hinweis, Start mit `--appimage-extract-and-run` anbieten)
- Kein Platz auf der Platte

## Umgang mit dem GitHub-Limit

Ohne Token erlaubt die GitHub-API 60 Anfragen pro Stunde. Eine Detailseite darf deshalb höchstens eine API-Anfrage kosten.

- **Repo-Daten** (Sterne, Lizenz, letztes Release, Standard-Branch, Name der README-Datei) stehen schon in der `catalog.json`. Keine Anfrage.
- **README und Bilder** kommen von `raw.githubusercontent.com` und laufen nicht über die API.
- **Releases** sind die eine API-Anfrage pro Detailseite, mit ETag und Cache in SQLite. Als Ausweichweg bei erreichtem Limit: der Feed `releases.atom` des Repos, der Versionen und Notizen liefert, aber keine Dateigrößen.
- **Update-Prüfung:** eine Anfrage pro installierter App und Tag, ebenfalls mit ETag.
- **Token:** optional in den Einstellungen, am einfachsten über die Geräte-Anmeldung von GitHub statt eines von Hand erzeugten Tokens. Damit gelten 5.000 Anfragen pro Stunde.
- Zu prüfen: ob unveränderte Antworten (304) ohne Token das Limit schonen.

## Erster Start und Einbindung ins System

- **Bezug:** Imageladen ist selbst ein AppImage. Beim ersten Start richtet es sich ein wie jede andere App: Ablage unter `~/Applications/imageladen/`, Startmenü-Eintrag, Icon, Timer für die Update-Prüfung. Es erscheint in der eigenen Liste „Installiert“.
- **Katalog ohne Netz:** Ein Stand der `catalog.json` ist ins Binary eingebettet, damit der erste Start sofort etwas zeigt. Danach wird im Hintergrund aktualisiert.
- **Suche:** läuft lokal über SQLite FTS5 auf Name, Beschreibung und Repo.
- **Öffnen von `.AppImage`-Dateien:** Imageladen meldet sich als Programm für diesen Dateityp an. Ein Doppelklick auf ein heruntergeladenes AppImage führt in den Dialog zum Übernehmen.
- **Benachrichtigungen:** `notify-send` bei verfügbaren Updates und nach automatischen Updates.
- **Rechtsklick am Starter:** `Actions` in der `.desktop`-Datei für „Nach Updates suchen“ und „Installierte Apps“.
- **Apps starten:** „Öffnen“ startet die App losgelöst vom Dienst. Ein Update ersetzt keine laufende Datei, sondern legt die neue Version daneben und stellt den Eintrag um.
- **Entfernen von Imageladen:** fragt, ob die verwalteten Apps bleiben sollen. Wenn ja, bleiben Dateien und Startmenü-Einträge unverändert.
- **Kein Tracking:** Anfragen gehen nur an GitHub und das Katalog-Repo.

## Sonderfälle bei AppImages

- AppImages vom alten Typ 1 kennen `--appimage-extract` nicht. Icon und `.desktop` werden dann über eine SquashFS- beziehungsweise ISO-Bibliothek gelesen oder die App bekommt einen einfachen Eintrag mit dem Katalog-Icon.
- Releases, die das AppImage in einem Archiv verpacken, bleiben im ersten Wurf außen vor.
- Installiert wird immer nur für den angemeldeten Benutzer, nie systemweit.

## Teil 3: Schnittstelle

Die Oberfläche spricht über den typisierten Hono-Client mit der REST-API. Die Routen rufen die Kern-Module auf und enthalten selbst keine Logik.

```
GET    /api/catalog?q=&category=&sort=
GET    /api/featured
GET    /api/apps/:id
GET    /api/apps/:id/readme
GET    /api/apps/:id/releases
GET    /api/installed
POST   /api/installed                {id | repo, version?, asset?}
DELETE /api/installed/:id
POST   /api/installed/:id/update
POST   /api/installed/:id/version    {version, pin}
PATCH  /api/installed/:id            {mode}
POST   /api/sources/github/preview   {url}
GET    /api/scan
POST   /api/scan/adopt               {path}
GET    /api/events                   (Server-Sent Events: Fortschritt)
GET    /api/settings, PUT /api/settings
```

Eingaben und Ausgaben sind Zod-Schemata, die Oberfläche, API und Kommandozeile teilen. Ein OpenAPI-Dokument lässt sich daraus später erzeugen.

## Kommandozeile (auch für Agenten)

Dasselbe Binary ist Dienst und Kommandozeile. Die Befehle benutzen die Kern-Module direkt und brauchen keinen laufenden Dienst. Alles, was die Oberfläche kann, geht auch hier.

```
laden search <text> [--category <key>] [--limit n]
laden info <id|owner/repo>
laden readme <id|owner/repo>
laden releases <id|owner/repo>
laden install <id|owner/repo|github-url> [--version v] [--asset name]
laden remove <id>
laden list [--updates]
laden update [<id>] [--check]
laden version <id> <version> [--pin | --unpin]
laden scan
laden adopt <pfad>
laden open            (startet den Dienst und öffnet die Oberfläche)
laden serve           (nur der Dienst)
```

**Regeln, damit Agenten damit arbeiten können**
- `--json` bei jedem Befehl: ein JSON-Dokument auf stdout, dieselben Zod-Schemata wie die API. Fortschritt und Hinweise gehen auf stderr.
- Nie eine Rückfrage. Mehrdeutiges endet mit Fehler und der Liste der Möglichkeiten, zum Beispiel mehrere passende Assets, und wird über `--asset` aufgelöst.
- Feste Exit-Codes: 0 Erfolg, 1 Fehler, 2 falscher Aufruf, 3 nicht gefunden, 4 mehrdeutig, 5 Netzwerk oder GitHub-Limit.
- Fehler tragen denselben Code wie in der Oberfläche (`no_matching_asset`).
- `--dry-run` bei `install`, `remove` und `update` zeigt, was passieren würde.
- `--help` bei jedem Befehl mit Beispielen.
- Gleichzeitige Zugriffe von Dienst und Kommandozeile sichert eine Sperrdatei pro App ab.

**Dazu ein Skill:** `SKILL.md` im Repo beschreibt die Befehle und typische Abläufe („finde und installiere X“, „halte alles aktuell“). Ein eigener MCP-Server ist am Anfang nicht nötig.

## Teil 4: Oberfläche

Screens wie im Mockup:
1. Entdecken (Aufmacher, Sammlungen, Top-Charts, Neu aktualisiert)
2. Kategorie und Suche
3. Detailseite (Kopf, Screenshot-Galerie, README, Releases, Vertrauen)
4. Installiert und Updates
5. Dialog „Von GitHub hinzufügen“
6. Dialog „Version wechseln“
7. Zustände beim Installieren
8. Einstellungen (GitHub-Token, Ordner, Standard für Updates) und Übernehmen vorhandener AppImages, ohne Mockup

Ein GitHub-Link in der Suche öffnet direkt den Dialog „Von GitHub hinzufügen“.

Auf der Detailseite ist das Repo-Tag im Kopf ein Link, der die GitHub-Seite des Projekts im Browser öffnet. Links innerhalb der README öffnen ebenfalls im Browser, relative Links werden dafür auf das Repo umgeschrieben.

## Übersetzungen

Paraglide JS (inlang) von Anfang an, damit keine festen Texte in den Komponenten landen.

- **Sprachen:** Deutsch und Englisch zum Start. Englisch ist die Basissprache, weil die Zielgruppe international ist.
- **Dateien:** `messages/en.json` und `messages/de.json`, Einstellungen in `project.inlang/settings.json`.
- **Einbindung:** Paraglide-Plugin im Vite-Build der Oberfläche. Die Komponenten rufen die erzeugten Funktionen auf (`m.install()`, `m.update_available({ from, to })`). Nicht benutzte Texte fallen beim Build heraus.
- **Sprachwahl:** Zuerst die Einstellung des Nutzers, sonst die Sprache des Browsers, sonst Englisch. Keine Sprache in der URL, weil die App lokal läuft und nicht indexiert wird.
- **Texte aus dem Dienst:** Die API liefert Fehler als Code mit Parametern (`{ "code": "no_matching_asset", "arch": "x86_64" }`), übersetzt wird nur in der Oberfläche. Der Dienst selbst bleibt sprachfrei.
- **Kommandozeile:** Ausgaben auf Englisch, mit `--json` ohnehin sprachfrei.
- **Nicht übersetzt:** Beschreibungen aus dem Katalog und READMEs bleiben in der Sprache des Projekts, also meist Englisch. Die Kategorienamen sind eigene Texte und werden übersetzt, im Katalog stehen dafür feste Schlüssel (`development`, `games`).
- **CI:** `checks i18n` aus `@firsttris/checks` prüft gleiche Schlüssel und Platzhalter in allen Sprachen, unbenutzte Texte und feste Texte im Code.

## Teil 5: Tests und CI

- **Unit (Vitest):** `assets` mit echten Release-Antworten als Fixtures (viele Fälle), Parser im Katalog-Build, Erzeugung der `.desktop`-Datei, Umschreiben der README-Links.
- **Integration:** `installer`, `updater` und `scanner` mit temporärem `HOME` und einem kleinen Test-AppImage. GitHub wird durch einen lokalen Mock ersetzt.
- **End-to-End (Playwright):** Ein Durchlauf: suchen, installieren, aktualisieren, Version wechseln, entfernen. Dazu ein Accessibility-Test, der jede Seite des Route-Trees öffnet (`checks pages`).
- **Screenshots:** Für README und Doku über den Workflow „Update screenshots“.
- **Checks:** `@firsttris/checks` mit `file-size` (400 Zeilen), `pages`, `i18n`, `cycles` und `let`, eingerichtet über `checks.json`.
- **CI:** eigenes `ci.yml` mit dem gemeinsamen Kopf: Biome, `tsc --noEmit`, Checks, Vitest, Playwright, Build des Binarys und des AppImages.

## Repository und Auslieferung

- **Vorlagen:** README aus `templates/README.template.md`, CLAUDE.md aus `templates/CLAUDE.template.md`, Code-Stil funktional wie dort beschrieben.
- **Sprache:** alles auf Englisch, siehe Abschnitt „Sprache“.
- **Releases:** Version in `package.json`, Tag `vX.Y.Z` über den gemeinsamen Workflow `bump-version.yml`. `release.yml` ruft zuerst das eigene CI, baut das AppImage und erzeugt das GitHub-Release mit `github-release.yml`. Ein Docker-Image gibt es nicht.
- **Selbst-Update:** Die App aktualisiert sich über ihre eigenen GitHub-Releases, mit derselben Logik wie für alle anderen Apps.
- **Renovate:** gemeinsames Preset `renovate/default.json5`.
- **Doku:** Seite auf GitHub Pages. `tech-stack.md` nennt dafür MkDocs Material, zuletzt war für die Apps Zensical im Gespräch. Vor dem Start klären und `tech-stack.md` angleichen.
- **Lizenz:** GPL-3.0-only nach der Lizenztabelle (Programm, das auf dem Rechner installiert wird, wie Prefixr), mit `LICENSE` und `NOTICE`.

## Reihenfolge

| Schritt | Inhalt | Ergebnis |
|---|---|---|
| 1 | Katalog-Build, `catalog` | `catalog.json` steht, Suche funktioniert |
| 2 | `github`, Detailseite | Stöbern mit README |
| 3 | `assets`, `installer`, `registry`, Kommandozeile mit `--json` | Installieren und Entfernen, ab hier nutzbar, auch für Agenten |
| 4 | `updater`, Releases-Tab, Version wechseln | Vollständige Verwaltung |
| 5 | „Von GitHub hinzufügen“, `scanner` | Alles außerhalb des Katalogs |
| 6 | Einstellungen, Fehlerfälle, Timer | Alltagstauglich |
| 7 | Verpackung als AppImage, Selbst-Update, Doku | Veröffentlichung |

## Abnahme pro Schritt

Damit ein Agent jeden Schritt selbst abschließen kann, hat jeder ein prüfbares Ziel:

| Schritt | Fertig, wenn |
|---|---|
| 1 | `catalog.json` enthält über 9.000 Einträge mit Repo, Kategorie und Icon, `laden search api --json` liefert Treffer |
| 2 | Die Detailseite zeigt für 50 Stichproben aus dem Katalog README und Bilder ohne tote Links |
| 3 | `laden install`, `laden list` und `laden remove` laufen im Integrationstest mit temporärem `HOME` durch, der Startmenü-Eintrag ist gültig (`desktop-file-validate`) |
| 4 | Update, Versionswechsel und Pinnen laufen im Integrationstest gegen den GitHub-Mock |
| 5 | Ein Repo außerhalb des Katalogs lässt sich hinzufügen, ein vorhandenes AppImage übernehmen |
| 6 | Jeder Fehlerfall hat einen Test und eine übersetzte Meldung |
| 7 | Das veröffentlichte AppImage richtet sich auf einem frischen System selbst ein und aktualisiert sich |

## Spätere Ideen

- Liste der installierten Apps exportieren und importieren
- Sauberes Deinstallieren inklusive Konfiguration (`--appimage-portable-home`)
- Community-Sammlungen per Pull Request
- „Zu Steam hinzufügen“ nur bei Spielen
- Sandbox pro App über bubblewrap
- Native Fensterhülle

## Offene Entscheidungen

- Lizenz der Katalogdaten (AM) und des Katalog-Repos
- Doku-Werkzeug: MkDocs Material oder Zensical
- Hosting der `catalog.json`
- Befehl `laden`: prüfen, ob es ein gleichnamiges Programm oder Paket gibt
