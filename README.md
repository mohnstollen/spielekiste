# Spielekiste – Offline-Spiele als PWA

Neun Spiele, Schach mit Coach, Schachaufgaben, eine Schachschule, ein Schafkopf-Tutor, Schafkopf-Partien und ein Wissensquiz – mit Spielständen, Profilen, Statistik und Bestenlisten:
Sudoku (5 Stufen) · Minesweeper · 2048 · Solitär (Klondike) · FreeCell · Vier gewinnt · Reversi · Snake · Memory.

**Schachschule:** Schach lernen in kleinen Schritten – 9 Kapitel mit 34 Lektionen: Brett, Figuren, Schlagen & Werte,
Bauernspiel gegen den Computer, Schach/Matt/Patt, Sonderregeln, Matt in einem und zwei Zügen, die Grundmatts
(zwei Türme, Dame, Turm – gegen einen verteidigenden Computer) und Taktik (Gabel, Fesselung, Spieß, Abzug).
Jede Lektion mischt kurze Erklärungen mit Übungen am Brett: Felder finden, Zugfelder markieren, Sterne einsammeln,
den richtigen Zug finden, Quizfragen, Kombinationen, bei denen der Computer antwortet. Unerlaubte Züge werden erklärt
(„Der Läufer zieht nur schräg“, „Dein König stünde im Schach“), Tipps kommen in Stufen, pro Lektion gibt es bis zu drei Sterne.

**Schach:** Ganze Partien gegen den Computer (Leicht, Mittel, Schwer) mit **Coach**: Er warnt, bevor ein Zug eine Figur
einstellt oder ein Matt zulässt, meldet übersehene Matts und umrandet gefährdete Figuren. Züge lassen sich zurücknehmen,
ein Tipp zeigt einen guten Zug, und nach der Partie zeigt ein **Rückblick**, wo es bessere Züge gab.
Die KI rechnet in einem Web Worker, damit die Oberfläche flüssig bleibt.

**Schachaufgaben:** Runden mit 10 Aufgaben (Matt in 1, Matt in 2, Material gewinnen), 3 Schachaufgaben im Rätsel des Tages
und eine **Lernkartei**: Falsch gelöste Aufgaben kommen am nächsten Tag wieder, dann nach 3, 7 und 14 Tagen.

**Schafkopf-Tutor:** Schafkopf lernen von Anfang an – 6 Kapitel mit 28 Lektionen: Karten und Augen, Trumpf und Farben,
der Stich (gewinnen, bedienen, schmieren), der Spielablauf (geben, ansagen, Spielarten, Abrechnung) das Sauspiel mit Rufsau, dazu Wenz und Solo.
Die Übungen sind meist zufällig gemischt, falsche Antworten werden begründet. Dazu kommen ganze Runden gegen drei Computerspieler:
erst zum Zuschauen mit Begründung jeder Karte, dann zum Selberspielen mit Tipps – Sauspiel, Wenz, Solo und das Spiel gegen einen
Alleinspieler, am Ende mit Ansagen und Überbieten.

**Schafkopf:** Freie Partien über 4, 8 oder 16 Runden gegen drei Computerspieler, mit Sauspiel, Wenz und Solo. Der Geber wechselt
reihum. Der Tarif ist frei einstellbar (Standard: Sauspiel 20, Wenz/Solo 50, Schneider, Schwarz und Laufende je 10 Cent), dazu
Hausregeln: Kontra und Re, mit oder ohne Wenz und neu geben, Doppelrunde, Ramsch oder „der Alte muss“, wenn alle passen. Ein Spielzettel zeigt
jede Runde und den Kontostand aller vier. Partien lassen sich jederzeit unterbrechen; die Bestenliste wertet den Kontostand am Ende
(nur mit Standardtarif und Standardregeln).

**Quizleiter:** 15 Fragen aus dem Allgemeinwissen (345 Fragen in 5 Schwierigkeitsstufen), eine Punkteleiter bis 25.000
mit Sicherheitsstufen nach Frage 5 und 10, drei Joker (50:50, Publikum, Freund), Aussteigen jederzeit möglich.
Klassisch oder mit Zeitlimit, Bestenliste und „Quiz des Tages“ im Rätsel des Tages. Bereits gestellte Fragen werden pro Profil gemerkt
und erst wiederholt, wenn neue ausgehen.

**Rätsel des Tages:** Sudoku, Minesweeper und FreeCell liefern jeden Tag dasselbe Rätsel auf allen Geräten
(Zufall aus dem Datum). Mit Tagesserie und „Ergebnis teilen“ zum Vergleichen – ganz ohne Server.

Dazu `druck.html`: das Sudoku-Druckstudio (vier Sudokus pro A4-Seite, je Rätsel klassisch, **X-Sudoku** oder **Killer-Sudoku**
und eine Schwierigkeit, Spielregeln aufs Blatt und Lösungsseite wählbar; klassische und X-Sudokus lassen sich auch selbst eintippen).

Dazu `samurai.html`: **Samurai-Sudoku zum Ausdrucken** – fünf verschränkte Sudokus, ein Rätsel pro A4-Seite,
1 bis 4 Blätter mit je eigener Schwierigkeit, Spielregeln aufs Blatt und Lösungsseite (bis zu vier Lösungen pro Seite).

Dazu `zahlenraetsel.html`: das **Zahlenrätsel-Druckstudio** – vier Rätsel pro A4-Seite, je Rätsel **Kakuro** (8 × 8 bis 12 × 12),
**Futoshiki** oder **Rechenquadrat** (Rechen-Käfig-Rätsel, je 4 × 4 bis 7 × 7) in drei Stufen, Spielregeln aufs Blatt und Lösungsseite.

Dazu `strassen.html`: das **Zahlenstraßen-Druckstudio** – vier Rätsel pro A4-Seite, je Rätsel 6 × 6 oder 9 × 9 und
eine von vier Schwierigkeitsstufen, Spielregeln aufs Blatt und Lösungsseite wählbar. Jedes Rätsel hat genau eine Lösung;
die Stufe ergibt sich daraus, welche Lösungsschritte nötig sind.

Und `kreuzwort.html`: **Kreuzworträtsel zum Ausdrucken** – rechteckige Rätsel mit schwarzen Feldern und Hinweisliste
(Waagerecht/Senkrecht), ein Rätsel pro A4-Blatt. Größe (11×11 bis 13×13, 11×15), Schwierigkeit, Umlaute als AE/OE/UE oder Ä/Ö/Ü,
Lösungswort, Wortlängen und Lösungsseite wählbar; mehrere Blätter auf einmal. Jedes Rätsel hat eine Nummer:
dieselbe Nummer mit denselben Einstellungen ergibt immer dasselbe Rätsel.

Reines HTML/CSS/JavaScript, ohne Build-Schritt und ohne externe Abhängigkeiten.
Nach dem ersten Aufruf läuft alles komplett offline.

## Installieren

Eine PWA braucht einen Webserver. Als Datei per Doppelklick geöffnet funktioniert sie **nicht** (ES-Module und Service Worker).

**Schnell testen am PC:**

```bash
cd spielekiste
python3 -m http.server 8080
# Browser: http://localhost:8080
```

**Aufs Handy (Homeserver):** Den Ordner von einem beliebigen Webserver ausliefern lassen,
z. B. nginx, Caddy oder ein kleiner Docker-Container:

```bash
docker run -d --name spielekiste -p 8088:80 -v /pfad/zu/spielekiste:/usr/share/nginx/html:ro nginx:alpine
```

Damit Android die App installieren kann, ist **HTTPS** nötig (Ausnahme: `localhost`).
Hinter deinem Reverse Proxy mit Zertifikat läuft das sofort. Läuft das Ganze in einem Unterordner,
z. B. `https://server/spiele/`, geht das auch, weil alle Pfade relativ sind.

Danach in Chrome auf Android: Menü ⋮ → **„App installieren“** bzw. „Zum Startbildschirm hinzufügen“.

## Daten

- Gespeichert wird lokal im Browser (IndexedDB): Profile, laufende Spiele, Statistiken, Bestenlisten (Top 20 je Spiel und Stufe).
- Unter **Profile & Einstellungen** gibt es Sicherung herunterladen/einspielen (JSON).
- Die App bittet den Browser um dauerhaften Speicher. Als installierte App wird das meist gewährt.

## Updates

Nach Änderungen an Dateien in `sw.js` die Konstante `VERSION` hochzählen.
Dann lädt das Handy beim nächsten Start die neue Fassung (ggf. App einmal schließen und neu öffnen).

## Aufbau

```
index.html, manifest.webmanifest, sw.js
css/style.css
js/app.js            Menü, Navigation, Profile, Bestenlisten, Statistik, Einstellungen
js/storage.js        Speicher (IndexedDB, Rückfall localStorage)
js/lib/util.js       Stoppuhr, Wischgesten, Hilfsfunktionen
js/lib/sudoku-core.js  Sudoku-Generator und Löser für klassisch und X-Sudoku (Spiel und Druckstudio)
js/lib/killer-core.js  Killer-Sudoku: Käfige bilden, eindeutig machen (teilen) und erschweren (zusammenlegen), Löser, Bewertung
js/lib/sudoku-worker.js Web Worker für das Druckstudio (druck.html)
js/lib/latin.js        Gemeinsames für lateinische Quadrate (Futoshiki, Rechenquadrat): Zufallsquadrat, Einer, Paare/Tripel
js/lib/futoshiki-core.js     Futoshiki: Generator (Zeichen und Vorgaben weglassen, solange die Stufe reicht), Löser
js/lib/rechenquadrat-core.js Rechenquadrat: Käfige mit + − × :, teilen bis lösbar, zusammenlegen zum Erschweren, Löser
js/lib/kakuro-core.js        Kakuro: Muster mit Abschnitten von 2 bis 7 Feldern, Füllung so lange ändern, bis die Stufe aufgeht, Löser
js/lib/zahlenraetsel-worker.js Web Worker für zahlenraetsel.html
js/lib/samurai-core.js Samurai-Sudoku: 21×21-Feld aus fünf Sudokus, Generator, Löser, logische Bewertung (samurai.html)
js/lib/cards.js      Kartendarstellung, Ziehen/Antippen, FreeCell-Spielnummern
js/lib/chess-core.js    Schachregeln: FEN, Zuggenerator, Schach/Matt/Patt, Notation (K D T L S), Erklärungen für unerlaubte Züge
js/lib/chess-board.js   Schachbrett mit eigenen SVG-Figuren, Antippen/Ziehen, Markierungen, Pfeile, Animation
js/lib/chess-lessons.js Lehrstoff der Schachschule (Kapitel → Lektionen → Schritte)
js/lib/chess-ai.js      Schach-KI: Bewertung (Feldtabellen, Mattführung), Alpha-Beta-Suche mit Zeitlimit, Matt-Löser, Coach-Analyse
js/lib/chess-worker.js  Web Worker, in dem die KI rechnet; chess-engine.js spricht mit ihm (Rückfall: direkt rechnen)
js/lib/schafkopf-core.js    Schafkopf-Regeln: Trümpfe, Stich, Bedienen, Rufsau, Abrechnung, einfache Mitspieler mit Begründung
js/lib/schafkopf-cards.js   Bayerisches Blatt als eigene SVG-Zeichnungen
js/lib/schafkopf-table.js   Spieltisch und Ablauf einer ganzen Runde (Tutor und freie Partien)
js/lib/schafkopf-rules.js   Tarif und Hausregeln der freien Partien: Vorgaben, Formular, Zusammenfassung
js/lib/schafkopf-lessons.js Lehrstoff des Schafkopf-Tutors (Kapitel → Lektionen → Schritte)
js/lib/quiz-questions.js Fragen der Quizleiter (Stufe, Kategorie, Frage, richtige und drei falsche Antworten)
js/lib/chess-puzzles.js Aufgaben-Sammlung, erzeugt mit tools/make-puzzles.mjs (Engine-Partien mit eingestreutem Patzer)
js/lib/crossword-core.js  Kreuzworträtsel-Generator: füllt das Raster Feld für Feld mit Rücksetzen (Präfixbaum), nummeriert, wählt Hinweise und Lösungswort
js/lib/crossword-worker.js Web Worker für den Generator (kreuzwort.html)
js/lib/strassen-core.js   Zahlenstraßen: Generator (Muster, Füllen, Vorgaben entfernen), Löser, Bewertung nach Lösungsschritten
js/lib/strassen-worker.js Web Worker für den Generator (strassen.html)
js/lib/crossword-words.js  Wörter und Hinweise, erzeugt mit tools/make-crossword-words.mjs (CC BY-SA 4.0, siehe unten)
js/games/*.js        ein Modul pro Spiel
```

**Neues Spiel hinzufügen:** Datei in `js/games/` anlegen, in `js/games/index.js` eintragen
und in `sw.js` zur Dateiliste hinzufügen. Ein Spiel ist ein Objekt mit:

| Feld | Bedeutung |
|---|---|
| `id, name, icon, desc, help` | Anzeige |
| `variants` | `[{id, label}]` – Stufen/Größen, je Variante eigene Bestenliste |
| `metric` | `{type: 'time'|'points'|'moves', better: 'low'|'high', label, always}` – `always: true` = auch ohne Sieg werten (z. B. Punkte) |
| `abandon(state)` | Ergebnis beim Aufgeben oder `null` |
| `variantInfo(vid, pid)`, `variantsTitle` (optional) | eigener Text unter jeder Variante bzw. eigene Überschrift (z. B. Lernfortschritt) |
| `daily` (optional) | `{variant(tag), label(tag)}` – nimmt am Rätsel des Tages teil; das Spiel erzeugt dann sein Rätsel mit `withSeed(ctx.daily.seed, …)` |
| `start(el, ctx)` | Spiel aufbauen; gibt `{key, pause, resume, resize, destroy}` zurück |

`ctx` bietet `daily` (null oder `{key, index, seed}`), `saved`, `save(state)`, `finish({won, value, detail, draw, title, quiet})` (quiet = nur speichern, das Spiel zeigt das Ergebnis selbst), `restart(abandonResult)`, `setInfo(html)`, `fmtTime`, `toast`, `modal`.

## Wortdaten der Kreuzworträtsel

`js/lib/crossword-words.js` stammt aus den Daten von [raetsel-zum-ausdrucken.de](https://raetsel-zum-ausdrucken.de/daten/)
(Synonyme © [OpenThesaurus](https://www.openthesaurus.de)-Mitwirkende, Geläufigkeit aus wordfreq) und steht wie diese unter
[CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/deed.de). Verändert: Auswahl, Hinweise gefiltert
(keine, die das Wort verraten oder länger als 28 Zeichen sind), höchstens vier Hinweise je Wort.
Der Programmcode ist davon nicht betroffen.

Neuen Datenstand einspielen (Node 22.15 oder neuer):

```bash
curl -O https://raetsel-zum-ausdrucken.de/daten/2612.sqlite.zst
node tools/make-crossword-words.mjs 2612.sqlite.zst
```

Achtung: Mit einer neuen Wortliste ergeben die Rätselnummern andere Rätsel.
