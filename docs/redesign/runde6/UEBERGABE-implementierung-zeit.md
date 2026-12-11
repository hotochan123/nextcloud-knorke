# Übergabe: Projektplan und Zeitstrahl umsetzen

Stand 06.12.2026. Für alle, die das in Knorke bauen, ob Person oder Coding-Instanz. Diese Datei ist der Einstieg. **Verbindlich für das Was** sind die Werte-Tabellen in `runde6.md` (Abschnitt „Empfehlung (entschieden)“). Wie es aussieht und sich bedient, zeigt `runde6.html`.

Alles ist entschieden, auch F1–F14 (wie empfohlen). Gestaltungsfragen sind keine offen. Was beim Bauen neu auftaucht, bekommt die Nummer F15 und folgende (§9).

## 1. Lesereihenfolge

1. **Diese Datei** (§2–§4): Was ist fest, was ist frei, wie liegen die Daten?
2. **`runde6.html#E`**: das Zielbild in zwei Bildern, dazu die Tabelle der Funktionen.
3. **`runde6.html#A0`**: zum Ausprobieren. So soll sich Ziehen, Plakette und Einrasten anfühlen.
4. **`runde6.md`**, Abschnitt „Empfehlung (entschieden)“: alle Maße, Farben, Schriftgrößen, Zoom- und Bedienregeln.
5. **Abläufe:** je nach Arbeitsschritt `runde6.html#A2` bis `#A8` und `#I3`.
6. **`UEBERGABE-6.md`**: der ursprüngliche Auftrag. §2 ist der feste Rahmen (Konva, Arial, Palette, Nextcloud-Vue-Bausteine), §3.4 die Mängelliste.

Der Code in `src6/` ist **Anschauung, kein Vorbild**. Er zeichnet mit Canvas 2D, ohne Konva, ohne Ereignismodell und ohne Undo. Übernehmen kann man die Rechenwege:
- Datumsachse: `unitsOf`, `planLayout` in `src6/zeitplan.js`;
- Platzierung in Etagen: `placeEvents` in `src6/zeitstrahl.js`;
- Gruppieren beim Herauszoomen: `drawCompact` in `src6/flows6.js`.

## 2. Was fest ist und was frei

**Fest (bitte nicht ohne Rückfrage ändern):**
- **Formen:** Z1 für den Projektplan, C1 für den Zeitstrahl, I3 zum Anlegen.
- **Ansichten:** Z2-Tabelle, C2-Spuren und C3-Senkrecht sind zuschaltbare Ansichten. C3 gilt automatisch unter 600 px Bildschirmbreite.
- **Name:** „Zeitplan“ heißt „**Projektplan**“, englisch „Project plan“. „Zeitstrahl“ bleibt, englisch „Chronology“ (F1).
- **Farben:** nur Palette (§2.1) und die Hauptfarbe der Instanz. Die Sonderfarben von heute fallen weg (#fff3bf, #b35c00, #b2f2bb, #2b8a3e, #e03131, Meilenstein #5165d3).
- **Werte:** alle Maße, Schriftgrößen und Abstände aus den Tabellen in `runde6.md`.
- **Kein Rechtsklick nötig:** Kein Schritt darf nur per Rechtsklick oder langem Drücken gehen. Das Rechtsklick-Menü darf bleiben, als Abkürzung.
- **Daten bleiben fest:** Startdatum oder Einheit ändern rastet nichts um. Erst beim nächsten Ziehen rastet es auf die neue Einheit (F5).
- **Wochen:** Sie beginnen am Montag (ISO-KW), der Start rastet auf den Montag (F3). Eine Arbeitswoche wird bis Freitag angezeigt, gefüllt wird bis Montag 0 Uhr (F4).
- **Zoomregel:**
  - Text unter 7 Bildschirm-px fällt weg; der Frame-Titel bleibt bis 5 px.
  - Raster- und Achsenlinien sind 1 Bildschirm-px.
  - Bedienelemente haben Bildschirmgröße: Plakette, Griffe, „+“, Geister.
- **Stift und Finger:** Der Stift bearbeitet, der Finger schwenkt und zoomt nur.
- **Ziele:** Treffer für Finger und Stift sind mindestens 44 px groß.
- **Bildquelle:** Die Quelle des Mauerfall-Fotos (Bundesarchiv, CC BY-SA 3.0 DE) bleibt erhalten, wo das Foto als Beispiel oder Vorlage auftaucht.

**Frei:**
- Aufteilung in Konva-Knoten und Vue-Bausteine, Dateinamen, Namen interner Funktionen.
- Animationen, solange sie unter 200 ms bleiben und bei `prefers-reduced-motion` entfallen.
- Feldnamen im Datenmodell (§3). Gibt es schon gleichwertige Felder, nehmt die.

## 3. Datenmodell (Vorschlag, Felder ergänzen statt ersetzen)

Daten sind immer **Kalenderdaten**, keine Pixel. Ein Datum ist ein ISO-Datum. Beim Zeitstrahl ist es zusätzlich ein Jahr mit Ära für sehr alte Daten. Den Parser für „44 v. Chr.“ und „65 Mio. v. Chr.“ gibt es heute schon; bitte weiterverwenden.

**Projektplan** (technisch weiter ein Frame mit Zeilen wie Swimlanes):

| Feld | Typ | Neu? | Bemerkung |
|---|---|---|---|
| `unit` | `day` \| `week` \| `month` \| `quarter` | `quarter` neu | Z-g |
| `start` | ISO-Datum | | rastet bei `week` auf Montag |
| `length` | Anzahl Einheiten | | wächst, wenn man über das Ende zieht |
| `rows[]` | `{ id, name, color }` | `color` neu | Palettenname; neue Zeilen nehmen die nächste Farbe |
| `bars[]` | `{ id, rowId, title, start, end, color?, progress?, assignee? }` | `color`, `progress`, `assignee` neu | `end` einschließlich; `color` leer = Zeilenfarbe; `progress` 0–100 |
| `milestones[]` | `{ id, rowId, title, date, allRows }` | `allRows` neu | Z-h |
| `dependencies[]` | `{ fromBarId, toBarId }` | neu | aus einem Verbinder von Balken-Ende zu Balken-Anfang; nur Warnung (F6) |
| `view` | `plan` \| `table` | neu | Z2-Tabelle als Ansicht |

**Zeitstrahl:**

| Feld | Typ | Neu? | Bemerkung |
|---|---|---|---|
| `from`, `to` | Datum mit Ära | `to` neu, falls heute nur `start` + Länge | beide Enden ziehbar (§3.4 Punkt 13) |
| `unit` | `day` \| `week` \| `month` \| `year` | | |
| `scale` | `linear` \| `log` | | |
| `events[]` | `{ id, date, title, text?, kind, categoryId?, icon?, image?, source?, link? }` | alles außer `date`, `title`, `text` | `kind`: `point` \| `card` \| `image` \| `big`. `image` = Nextcloud-Datei-ID |
| `periods[]` | `{ id, from, to, title, color, display }` | `color`, `display` | `display`: `line` \| `bracket` |
| `categories[]` | `{ id, name, color }` | neu | je Zeitstrahl; Legende ab 2 (F7) |
| `view` | `line` \| `lanes` \| `vertical` | neu | C1 / C2 / C3 |

Die Platzierung der Karten (Etage, oben/unten) wird **nicht gespeichert**. Sie wird beim Zeichnen berechnet, damit alle Mitarbeitenden dasselbe Bild sehen.

## 4. Bestehende Pläne und Zeitstrahlen (F14)

Knorke ist noch nicht produktiv. Bestehende Objekte müssen nur **ohne Fehler laden**.

| Heute | Danach |
|---|---|
| Frame-Variante „Zeitplan“ | Projektplan. Zeilen bekommen der Reihe nach Palettenfarben; Balken ohne eigene Farbe nehmen die Zeilenfarbe |
| Balkenfarbe außerhalb der Palette | nächstliegende Palettenfarbe |
| Zeilen mit abweichender Höhe | alle auf 80 (§3.4 Punkt 10) |
| Verbinder zwischen Balken | bleibt Verbinder; geht er von Ende zu Anfang, wird zusätzlich `dependencies[]` gesetzt |
| Zeitstrahl-Karte (gelb) | `kind: card`, Kategorie leer (Farbe Grau) |
| Zeitraum-Band | `display: line`; überlappt es ein anderes Band, dann `bracket` |
| Startdatum im US-Format im Feld | Datum bleibt, nur die Anzeige folgt der Sprache |

**Fertig, wenn:** Die Beispiele aus den Bildern `02` und `07` laden ohne Fehler und zeigen dieselben Daten. Undo nach dem ersten Bearbeiten stellt nichts Altes falsch her.

## 5. Reihenfolge der Arbeit

Jeder Schritt lässt sich einzeln ausliefern. Schritt 0 zuerst, weil alles andere darauf aufbaut.

### Schritt 0: Bausteine

- **0a Farben:** Farben nur noch aus der Palette. Die Sonderfarben fallen weg (§2).
- **0b Datum:** Datumsformat je Sprache an einer Stelle: „9. Nov. 1989“ / „Nov 9, 1989“. Bereiche kurz: „8.–26. Feb.“ / „Feb 8–26“. Gilt auch für die Datumsfelder in den Kontextleisten (§3.4 Punkt 12).
- **0c Plakette:** #191b1d, Arial 13 fett weiß, 28 hoch, Radius 8, in Bildschirmgröße. Erscheint beim Ziehen und Überfahren.
- **0d Geist:** Fläche Hauptfarbe 7 %, Rand gestrichelt 5/4, 1,5 Bildschirm-px, „+“-Kreis 24 (Stift 32).
- **0e Zoomregel:** eine Hilfsfunktion „lesbar ab 7 Bildschirm-px“ und 1-px-Linien unabhängig vom Zoom.

**Fertig, wenn:**
- Plakette und Geist sehen bei 25 %, 100 % und 200 % gleich groß aus.
- Kein Hex-Wert außerhalb der Palette steht im Code von Projektplan und Zeitstrahl.

### Schritt 1: Projektplan zeichnen (Z1)

Achse, Kopfspalte, Zeilen, Balken mit Name und Daten, Meilensteine mit Datum, Heute-Fähnchen, Abhängigkeiten. Werte: `runde6.md`, Tabelle „Zeitplan (Z1)“. Bild: `runde6.html#Z1`.

**Fertig, wenn:**
- Jeder Balken zeigt Name und Daten, im Balken oder daneben.
- Ist rechts kein Platz, steht der Name gekürzt im Balken (ab 44 Breite) oder erscheint beim Überfahren.
- Text überdeckt nie anderen Text.
- Die Monatsgrenze ist deutlicher als die Einheitengrenze.
- „Heute“ verdeckt keine Achsenschrift.
- Fortschritt erscheint als dunklere Teilfüllung (kräftiger Ton 32 %).
- Eine Abhängigkeit mit zu frühem Nachfolger ist Koralle, gestrichelt und trägt das Warnsymbol.
- Bei 10 % bleiben nur Flächen.

### Schritt 2: Projektplan bedienen (A2, A3)

- **Anlegen:** Überfahren zeigt den Geisterbalken. Klick legt 1 Einheit an, Ziehen die gezogene Länge, jeweils mit Plakette. Danach ist das Namensfeld offen.
- **Verschieben:** Ziehen, mit Plakette. Rastet auf die Einheit; mit Alt frei auf Tage.
- **Dauer ändern:** Griffe links und rechts (12, Stift 16), mit Plakette „bis … · n Wochen (+1)“.
- **Kontextleiste am Balken:** Start, Ende, Dauer (NcDateTimePicker), Farbe, Fortschritt, Verantwortlich (nur Platz vorsehen, Z-d kommt später), Kommentar, „…“.
- **Kontextleiste am Plan:** Einheit, „Balken“, „Meilenstein“, Tabelle, Export, „…“.
- **Meilenstein:** Er hat einen Modus. Die Raute folgt dem Zeiger und rastet auf Tage; ein Klick setzt sie, dann ist das Namensfeld offen.
- **Zeile:** „+ Zeile“ unten, immer sichtbar beim Bearbeiten, nicht im Export.
- **Einheit:** Der Knopf sitzt am Achsenkopf und bietet Tag, Woche, Monat, Quartal.
- **Tastatur:**
  - Tab wählt Balken;
  - ← → verschiebt um eine Einheit;
  - Umschalt + ← → ändert das Ende;
  - Enter benennt, Entf löscht;
  - B legt einen Balken an, M einen Meilenstein.
- **Ziehen in einer leeren Zeile legt an.** Ein Lasso beginnt außerhalb oder mit Umschalt (F12).

**Fertig, wenn:**
- Alle Schritte aus `#A2` und `#A3` gehen nur mit der linken Maustaste und nur mit der Tastatur.
- Ein Wechsel Woche → Monat → Woche ändert keine Daten.
- Ein „bis“ vor dem „von“ wird getauscht, nicht verworfen.
- Undo nimmt jeden Schritt einzeln zurück.
- Zwei Personen, die gleichzeitig ziehen, sehen das Ergebnis der jeweils anderen, wie bei Formen.

### Schritt 3: Zeitstrahl zeichnen (C1)

Linie 6 dick, Epochen auf der Linie und als Klammer, Jahre, vier Ereignisarten, Stiele, Legende, Etagen ohne Überdecken. Auch logarithmisch („Erdgeschichte“). Werte: `runde6.md`, Tabelle „Zeitstrahl (C1)“. Bild: `runde6.html#C1`.

**Fertig, wenn:**
- Keine Karte überdeckt eine andere, keine ragt aus dem Frame (§3.4 Punkt 16). Der Frame wächst in der Höhe mit.
- Zeiträume verdecken keine Jahreszahlen.
- Jede Karte hängt über einen Stiel an ihrem Punkt.
- Bilder zeigen den ganzen Ausschnitt im eigenen Seitenverhältnis.
- Unter 40 % werden Karten zu Punkten. Was enger als 28 Bildschirm-px liegt, wird zu einer Zahl.

### Schritt 4: Zeitstrahl bedienen (A4, A5)

- **Linie als Anlege-Zone (±12 px, F11):**
  - Überfahren zeigt „+“ und das Datum.
  - Ein Klick legt ein Ereignis an.
  - Ziehen entlang der Linie legt einen Zeitraum an.
- **Neue Karte:** Sie öffnet sich dort, wo Platz ist. Sie hat ein Bildfeld („Bild hierher ziehen“, „Aus Dateien“, „Hochladen“), das Datum und ein Namensfeld.
- **Foto auf die Linie ziehen:** Es entsteht eine Bildkarte am Ablagedatum.
- **Datum ändern:** über das Feld oder durch Ziehen des Punkts entlang der Linie, mit Plakette.
- **Kontextleiste am Ereignis:** Datum, Art, Kategorie, Bild, Symbol, Link/Quelle (F10), Kommentar, „…“.
- **Kontextleiste am Zeitstrahl:** Von, Bis, Einheit, Abstände, „Ereignis“, „Zeitraum“, Kategorien, „…“.
- **Enden:** Beide lassen sich ziehen („früher“, „später“).
- **Tastatur:** E legt ein Ereignis an, R einen Zeitraum.

**Fertig, wenn:**
- `#A4` und `#A5` gehen ohne Rechtsklick und nur mit der Tastatur.
- Daten vor dem Start sammeln sich nicht mehr stumm am Rand: Der Zeitstrahl bietet „früher“ an.

### Schritt 5: Anlegen (I3)

- **Galerie:** Der Knopf „Einfügen“ öffnet eine Galerie mit sechs Diagrammen, je mit Vorschau und einem Satz.
- **Taste Z:** Sie öffnet die Galerie bei Projektplan und Zeitstrahl.
- **Frame-Werkzeug:** Es behält beide Einträge als Verknüpfung.
- **Startkarte im Objekt:**
  - Projektplan: Ab, Einheit, Länge.
  - Zeitstrahl: Von, Bis, Einheit.
  - Sie lässt sich überspringen.
- **Leere Zustände:**
  - Projektplan: Geisterzeile „Zieh hier einen Balken auf“.
  - Zeitstrahl: Hinweis „Klick auf die Linie …“ und ziehbare Enden.

**Fertig, wenn:**
- Kein Text nennt mehr „Zeitplan“.
- Bild: `runde6.html#I3`.

### Schritt 6: Tablet mit Stift (A7)

- **Stift-Tipp:**
  - auf eine leere Zeile: Knopf „Balken hier“, 44 hoch;
  - auf die Linie: „Ereignis · Datum“ und „Zeitraum ab hier“.
- **Größen:** Griffe 16, Kontextleiste 52, Felder im Datumswähler 44.
- **Finger:** Er schwenkt und zoomt nur.

**Fertig, wenn:** `#A7` geht auf einem Samsung-Tablet in Chrome ohne langes Drücken.

### Schritt 7: Ansichten (Z2, C2, C3) und Telefon (A8)

- **Z2-Tabelle:** Vorgang, Start, Ende, Dauer zum Tippen. Phasen mit Sammelbalken sind „schön“ und dürfen später kommen.
- **C2-Spuren:** eine Linie je Kategorie.
- **C3 senkrecht:**
  - Lücken über 8 Jahre werden gestaucht und beschriftet.
  - Unter 600 px Breite ist C3 immer an.
  - Auf dem Telefon nur ansehen; ein Tipp öffnet ein Blatt mit Bild, Text und Quelle.

**Fertig, wenn:**
- Auf 390 × 844 gibt es keine waagrechte Scrollleiste.
- Alle 10 Beispiel-Ereignisse sind lesbar (`#A8`).

### Später („schön zu haben“, nicht Teil dieser Übergabe)

- Z-d: Verantwortliche aus den Personen des Boards.
- Z-e: Nachfolger mitschieben (als Schalter).
- Z-f: Phasen auf- und zuklappen.
- C-f: unsichere Daten (F9).
- C-h: Vorführmodus.

## 6. Texte (DE / EN)

| Schlüssel | Deutsch | Englisch |
|---|---|---|
| `plan.name` | Projektplan | Project plan |
| `chrono.name` | Zeitstrahl | Chronology |
| `plan.gallery.desc` | Balken auf Wochen und Monaten | Bars on weeks and months |
| `chrono.gallery.desc` | Ereignisse auf echten Daten | Events on real dates |
| `plan.start.title` | Projektplan einrichten | Set up project plan |
| `chrono.start.title` | Zeitstrahl einrichten | Set up chronology |
| `start.from` / `start.to` / `start.since` | Von / Bis / Ab | From / To / Starting |
| `start.unit` / `start.length` | Einheit / Länge | Unit / Length |
| `start.done` / `start.skip` | Fertig / Überspringen | Done / Skip |
| `unit.day/week/month/quarter/year` | Tag / Woche / Monat / Quartal / Jahr | Day / Week / Month / Quarter / Year |
| `plan.empty` | Zieh hier einen Balken auf | Drag here to add a bar |
| `plan.addRow` | Zeile | Row |
| `plan.addBar` / `plan.addMilestone` | Balken / Meilenstein | Bar / Milestone |
| `plan.barHere` | Balken hier | Bar here |
| `plan.today` | Heute | Today |
| `plan.unitChanged` | Einheit ist jetzt {unit}. Alle Daten bleiben gleich. | Unit is now {unit}. All dates stay the same. |
| `plan.depConflict` | Beginnt vor dem Ende von „{title}“ | Starts before “{title}” ends |
| `field.start` / `field.end` / `field.duration` / `field.progress` | Start / Ende / Dauer / Fortschritt | Start / End / Duration / Progress |
| `duration.weeks` | {n} Woche / {n} Wochen | {n} week / {n} weeks |
| `chrono.hint` | Klicken: Ereignis · Ziehen: Zeitraum | Click: event · Drag: period |
| `chrono.empty` | Klick auf die Linie: Ereignis. Entlang ziehen: Zeitraum | Click the line to add an event. Drag along it to add a period |
| `chrono.earlier` / `chrono.later` | früher / später | earlier / later |
| `chrono.addEvent` / `chrono.addPeriod` | Ereignis / Zeitraum | Event / Period |
| `chrono.periodFromHere` | Zeitraum ab hier | Period from here |
| `event.kind.*` | Punkt / Karte / Bildkarte / Großes Ereignis | Dot / Card / Picture card / Key event |
| `event.image.drop` | Bild hierher ziehen | Drop a picture here |
| `event.image.files` / `event.image.upload` | Aus Dateien / Hochladen | From Files / Upload |
| `event.source` | Quelle | Source |
| `chrono.gap` | {n} Jahre später | {n} years later |
| `chrono.cluster` | {year} · {n} Ereignisse | {year} · {n} events |
| `view.table` / `view.lanes` / `view.vertical` | Tabelle / Spuren / Senkrecht | Table / Lanes / Vertical |
| `phone.readOnly` | Nur ansehen | View only |

Deutsch ist etwa 30 % länger. Alle Knöpfe und Felder müssen die deutsche Länge tragen, ohne abzuschneiden.

## 7. Gemeinsame Abnahme (für jeden Schritt)

- [ ] Kein Schritt braucht Rechtsklick oder langes Drücken; jeder geht auch mit der Tastatur.
- [ ] Kontrast WCAG 2.2 AA. Weiß auf kräftigen Tönen erreicht ≥ 5,04 : 1, #191b1d auf hellen Tönen ≥ 9,5 : 1. Hover und Fokus senken den Kontrast nie; jeder Fokus hat einen sichtbaren Ring.
- [ ] Zoom 10 / 25 / 100 / 200 % nach der Tabelle „Zoomregeln“ geprüft.
- [ ] Export PNG, SVG und PDF zeichnet wie die Leinwand, ohne Geister, „+ Zeile“ und Einheit-Knopf.
- [ ] Undo, Mehrbenutzer-Bearbeitung und Sperren wie bei allen Objekten.
- [ ] CSV-Export enthält weiter alle Daten, dazu die neuen Felder; eine Zeile je Balken oder Ereignis.
- [ ] Geprüft auf:
  - Desktop mit Maus (Chromium, Firefox);
  - Mac mit Safari;
  - Samsung-Tablet mit Stift in Chrome;
  - Telefon 390 × 844 (nur ansehen).
- [ ] Deutsch und Englisch; Datumsformate je Sprache.
- [ ] Dunkelmodus: Die Leinwand bleibt hell (#f3f2f0), nur die Leisten werden dunkel.

## 8. Arbeitsweise

- **Pull Requests:** ein Pull Request je Schritt (0, 1, 2 …). Titel zum Beispiel „Projektplan: Schritt 2 Bedienung (A2, A3)“.
- **Im Pull-Request-Text:**
  - welche „Fertig, wenn“-Punkte erfüllt sind;
  - ein Bildschirmfoto bei 100 % neben dem passenden Bild aus `runde6.html`.
- **Abweichungen:** Wer von einem Wert in `runde6.md` abweicht, schreibt das als F15+ (§9) auf, statt es still zu ändern.

## 9. Neue Fragen

Was beim Bauen auftaucht, kommt hierher. Nummern ab F15, jeweils mit Empfehlung.

*(noch keine)*
