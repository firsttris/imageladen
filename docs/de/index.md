---
title: Ein App-Store für AppImages
description: >-
  Imageladen findet, installiert und aktualisiert AppImages unter Linux: ein Katalog mit den READMEs der Projekte,
  Installation mit einem Klick samt Startmenü-Eintrag, automatische Updates und die neuesten 20 Releases einen Klick entfernt.
hide:
  - navigation
  - toc
---

<!-- Die deutsche Fassung von ../index.md: gleiche Anker, gleiche Bilder. Seiten, die es nur auf Englisch gibt,
     sind mit ../ verlinkt. -->

<div class="showcase-hero" markdown>

<p class="showcase-kicker">App-Store für AppImages</p>

# Apps für Linux, direkt von denen, die sie machen. { #apps-for-linux-from-the-people-who-make-them }

<p class="showcase-claim">Imageladen findet AppImages, zeigt die README des Projekts, installiert mit einem Klick
und hält jede App aktuell. Direkt aus den GitHub-Releases der Projekte, nur für deinen Benutzer, ohne Root.</p>

[Installieren](../install.md){ .md-button .md-button--primary } [Demo ausprobieren](https://firsttris.github.io/imageladen/){ .md-button } [Quellcode auf GitHub](https://github.com/firsttris/imageladen){ .md-button }

</div>

<div class="showcase-shot" markdown>
![Entdecken in Imageladen: die App der Woche, eine Sammlung und die Charts](../screenshot-discover.png#only-light){ width="1440" height="900" }
![Entdecken in Imageladen: die App der Woche, eine Sammlung und die Charts](../screenshot-discover-dark.png#only-dark){ width="1440" height="900" }
</div>

<div class="showcase-feature" markdown>
<div markdown>
<span class="showcase-kicker">Detailseite</span>

## Die README des Projekts ist die Beschreibung { #the-projects-readme-is-the-description }

Keine Store-Texte: Imageladen zeigt die README aus dem Repository, ihre Bilder als Screenshots und die Fakten, die
dir helfen, einer App zu vertrauen, etwa Sterne, letztes Release und Lizenz. Ein Klick installiert die App und legt
sie in dein Startmenü.

[Imageladen benutzen](../using.md)
</div>
<div class="showcase-shot" markdown>
![Die Detailseite einer App mit Screenshots, der README von GitHub und den Fakten zum Vertrauen](../screenshot-detail.png#only-light){ width="1440" height="900" loading="lazy" }
![Die Detailseite einer App mit Screenshots, der README von GitHub und den Fakten zum Vertrauen](../screenshot-detail-dark.png#only-dark){ width="1440" height="900" loading="lazy" }
</div>
</div>

<div class="showcase-feature showcase-feature--flip" markdown>
<div markdown>
<span class="showcase-kicker">Updates</span>

## Aktuell, ohne daran zu denken { #up-to-date-without-thinking-about-it }

Imageladen sucht einmal am Tag nach Updates. Je App wählst du: Updates selbst installieren, nur Bescheid geben oder
dir überlassen. Ein Update ersetzt nie die laufende Datei; die neue Version liegt daneben.

[Updates und Versionen](../updates.md)
</div>
<div class="showcase-shot" markdown>
![Installierte Apps mit einem wartenden Update und dem Update-Modus jeder App](../screenshot-installed.png#only-light){ width="1440" height="900" loading="lazy" }
![Installierte Apps mit einem wartenden Update und dem Update-Modus jeder App](../screenshot-installed-dark.png#only-dark){ width="1440" height="900" loading="lazy" }
</div>
</div>

<div class="showcase-feature" markdown>
<div markdown>
<span class="showcase-kicker">Versionen</span>

## Zurück zur Version, die funktioniert hat { #back-to-the-version-that-worked }

Die vorherige Version bleibt auf der Platte, der Wechsel zurück dauert eine Sekunde. Die neuesten 20 Releases sind einen
Klick entfernt, und ein Pin hält eine App auf ihrer Version, bis du ihn löst.

[Version wechseln und pinnen](../updates.md#switching-version-and-pinning)
</div>
<div class="showcase-shot" markdown>
![Der Dialog „Version wechseln“: Versionen auf der Platte sofort, ältere neu geladen, mit Pin](../screenshot-versions.png#only-light){ width="1440" height="900" loading="lazy" }
![Der Dialog „Version wechseln“: Versionen auf der Platte sofort, ältere neu geladen, mit Pin](../screenshot-versions-dark.png#only-dark){ width="1440" height="900" loading="lazy" }
</div>
</div>

<div class="showcase-feature showcase-feature--flip" markdown>
<div markdown>
<span class="showcase-kicker">Mehr als der Katalog</span>

## Jedes GitHub-Projekt mit AppImage { #any-github-project-with-an-appimage }

Füge einen GitHub-Link ein, und Imageladen prüft, ob das neueste Release ein AppImage hat. Früher heruntergeladene
AppImages findet es in deinen Downloads und übernimmt sie, mit Updates, wenn das Repository bekannt ist.

[Von GitHub hinzufügen und übernehmen](../using.md#add-from-github)
</div>
<div class="showcase-shot" markdown>
![Von GitHub hinzufügen: das neueste Release des Repositorys mit seinem AppImage, bereit zum Installieren](../screenshot-add-github.png#only-light){ width="1440" height="900" loading="lazy" }
![Von GitHub hinzufügen: das neueste Release des Repositorys mit seinem AppImage, bereit zum Installieren](../screenshot-add-github-dark.png#only-dark){ width="1440" height="900" loading="lazy" }
</div>
</div>

<div class="showcase-cards" markdown>
<div markdown>
**Dein Benutzer, deine Dateien**

Apps landen in `~/Applications`, Einträge in deinem Startmenü. Ohne Root, ohne Konto; im Hintergrund läuft nur ein
täglicher Timer.
</div>
<div markdown>
**Eine Kommandozeile für Agenten**

`laden` kann alles, was die Oberfläche kann, mit `--json`, festen Exit-Codes und ohne je nachzufragen.
</div>
<div markdown>
**Nur GitHub**

Imageladen selbst spricht nur mit GitHub, dort liegt auch sein Katalog. Bilder einer README können von anderen Seiten
kommen. Kein Tracking.
</div>
</div>
