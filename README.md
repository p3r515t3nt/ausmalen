# Ausmalen für Amanda, Adam, David und das Baby

Ausmal-App für Amanda, Adam, David und das Baby (für kleine Kinder ab ca. 2 Jahren): Bild aussuchen, Farbe antippen, Fläche antippen, fertig.
Läuft auf jedem Handy und Tablet im Browser und lässt sich wie eine normale App auf den Startbildschirm legen.
Nach dem ersten Öffnen funktioniert sie auch ohne Internet.

## Was die App kann

- **252 eigene Ausmalbilder in 21 Kategorien:** Dinos, Noch mehr Dinos, Wilde Tiere, Bauernhof, Tierbabys, Im Wald, Im Meer, Blumen & Garten,
  Fahrzeuge, Baustelle, Obst & Leckeres, Weltraum & Himmel, Märchen, Rettungshunde, Schweinchen, Superhelden,
  Kleine Monster, Berufe, Spielplatz & Sport,
  Spielzeug & Feste, Zuhause & Draußen
- **Antippen zum Ausmalen:** keine Fehler, nichts malt über den Rand
- **Zauberstab:** malt eine Fläche in ihrer „richtigen“ Farbe aus (grüner Frosch, gelbes Küken)
- **Stift** zum freien Malen, **Radierer**, **Rückgängig**, **Neu anfangen**
- 18 Farben und 6 Muster (Regenbogen, Punkte, Streifen, Sterne, Herzen, Konfetti)
- Glitzer beim Ausmalen, Konfetti und Fanfare, wenn ein Bild fertig ist
- Liest Bildnamen und Farben vor (wenn das Handy eine deutsche Stimme hat)
- Speichert jedes Bild automatisch; unter **Meine Bilder** findet man alle angefangenen Bilder wieder
- **Überraschung:** zeigt ein zufälliges Bild

## Für Eltern

- **Elternbereich:** Zahnrad oben rechts auf der Startseite **gedrückt halten**. Dort lassen sich Töne und Vorlesen
  abschalten und alle Bilder zurücksetzen.
- **Bild speichern oder teilen:** beim Malen die Kamera-Taste **gedrückt halten**.
- Damit das Kind in der App bleibt: auf Android „App anpinnen“ (Einstellungen → Sicherheit), auf dem iPhone
  „Geführter Zugriff“ (Einstellungen → Bedienungshilfen).

## Auf dem Handy installieren

Die Seite muss einmal über eine Internetadresse (https) geöffnet werden, danach geht es auch offline.

**Android (Chrome):** Adresse öffnen → Menü ⋮ → **„Zum Startbildschirm hinzufügen“** bzw. **„App installieren“**.

**iPhone (Safari):** Adresse öffnen → Teilen-Knopf → **„Zum Home-Bildschirm“**.

## Für Entwickler

```
app/        die App (index.html, style.css, app.js; pictures.js, sw.js, Icons werden erzeugt)
pictures/   die Ausmalbilder als SVG, ein Ordner pro Kategorie
tools/      Prüfung, Vorschau und Build (Node.js)
```

Einmalig: `cd tools && npm install`

- `node tools/check.mjs pictures` – prüft alle Bilder (Format, Flächengröße, Motivgröße) und rendert Vorschaubilder nach `.preview/`
- `node tools/sheet.mjs [kategorie]` – Übersichtsblätter je Kategorie nach `.preview/`
- `node tools/build.mjs` – erzeugt `app/pictures.js`, Service Worker, Manifest, Icons und `dist/Ausmalen-fuer-Kinder.html`
  (alles in einer Datei)
- Lokal ansehen: `python -m http.server 5173 --directory app` → http://localhost:5173
  (der Offline-Cache ist auf localhost aus; mit `?sw=1` einschalten)

### Veröffentlichen

Die App liegt auf GitHub Pages: https://p3r515t3nt.github.io/ausmalen/ (Zweig `gh-pages` = Inhalt von `app/`).
Nach Änderungen: bauen, committen, dann

```
git subtree split --prefix app -b gh-pages && git push origin gh-pages
```

Installierte Apps holen sich die neue Version beim nächsten Öffnen mit Internet automatisch.

### Bildformat

Jedes Bild ist ein SVG mit `viewBox="0 0 800 800"`. Ausmalbare Flächen sind geschlossene Formen mit `fill="#fff"`
und `data-c="#Vorschlagsfarbe"`; alles andere sind feste Linien. Alle Regeln prüft `tools/check.mjs`.
Kategorien und Reihenfolge stehen in `tools/categories.mjs`.

Alle Motive sind eigene Zeichnungen, keine Figuren aus Filmen, Serien oder Comics.
