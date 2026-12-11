# Knorke: Zeitplan und Zeitstrahl neu gestalten

Stand 06.12.2026. Knorke ist ein Whiteboard in Nextcloud. Dieser Auftrag betrifft **nur** zwei Diagramme darin. Alles andere an Knorke (Leisten, Notizen, Formen, Verbinder, Frames …) bleibt, wie es ist. Diese Dinge sind fertig gestaltet und nicht Teil des Auftrags, ihre Werte stehen in §2.1 nur, damit der Entwurf dazu passt.

Die beiden Diagramme:

- **Zeitplan** (englisch „Timeline“): ein einfacher Projektplan mit Datumsachse, Zeilen, Balken und Meilensteinen.
- **Zeitstrahl** (englisch „Chronology“): eine Linie mit echten Daten, darauf Ereignisse und Zeiträume.

## 1. Worum es geht

Die Person sagt dazu: *„Der Zeitstrahl sieht ziemlich langweilig aus, kann lediglich Textereignisse anzeigen und ist wenig intuitiv bedienbar. Auch der Zeitplan.“*

Der Auftrag hat deshalb zwei Ziele:

1. **Aussehen:** Beide sollen lebendig und hochwertig wirken, nicht wie ein technisches Raster. Es darf ruhig etwas Freude machen, sie anzusehen, etwa wie eine gut gestaltete Infografik oder Roadmap.
2. **Bedienung:** Man soll ohne Anleitung darauf kommen, wie man etwas hinzufügt, verschiebt, datiert und ändert. **Kein Schritt darf nur per Rechtsklick oder langem Drücken gehen.**

**Neue Funktionen sind ausdrücklich erwünscht**, wenn sie die Bedienung einfacher oder die Darstellung reicher machen. Abschnitt 5 nennt Ideen, du darfst weitere vorschlagen. Sag zu jeder neuen Funktion, ob sie für dich unverzichtbar oder nur „schön zu haben“ ist.

Die Person ist keine Designerin und keine Entwicklerin. Sie entscheidet, indem sie auf Varianten zeigt. Zeig deshalb **Varianten nebeneinander**, jede mit einem Kürzel (Z1, Z2 … für den Zeitplan, C1, C2 … für den Zeitstrahl, I1 … für die Bedienung), immer mit **Z0 / C0 = heute** daneben. Sag in einfachen Worten, worin sich die Varianten unterscheiden.

**Bedienung zeigen, nicht nur Bilder:** Zu den wichtigsten Abläufen (Abschnitt 6) brauchen wir **Bildfolgen** (Schritt 1 → 2 → 3) oder klickbare Abläufe im Prototyp. Ein schönes Standbild allein reicht nicht.

**Ergebnis:**
- `runde6.html`: alle Varianten, Links wie `#Z2`, `#C3`, `#I1`;
- `runde6.md`: je Variante Für und Wider, am Ende eine Empfehlung mit Werten (Maße, Farben aus der Palette, Schriftgrößen, Zoomregeln), als Tabellen, damit sie sich direkt umsetzen lassen.

Keine Ressourcen aus dem Netz. Symbole: Phosphor (Regular).

**Knorke ist noch nicht produktiv.** Bestehende Zeitpläne und Zeitstrahlen müssen nur weiter ohne Fehler laden. Jede Variante darf für alle gelten.

## 2. Fester Rahmen

- **Leinwand und Zeichnen**
  - Knorke ist ein Whiteboard in Nextcloud. Die Leinwand zeichnet **Konva (Canvas 2D)**.
  - Erlaubt sind:
    - Rechtecke mit gerundeten Ecken, Pfade, Kreise, Linien mit Strichmustern;
    - Text, flache Farbflächen, Deckkraft;
    - weiche Schatten wie bei der Notiz (§2.1);
    - Ausschneiden (Clip).
  - **Neu erlaubt: Bilder in Ereignissen.** Das sind Fotos oder Grafiken, die jemand hochlädt oder aus Nextcloud-Dateien wählt. Notizen können schon Bilder enthalten, die Technik gibt es also.
  - Keine Texturen, keine Filter, keine Verläufe als Füllung.
- **Schrift und Farben**
  - **Die Leinwand bleibt bei Arial.** Größe, Gewicht, Zeilenabstand und Innenabstand sind frei.
  - **Die Palette ist fest:** 13 Farben, je ein heller und ein kräftiger Ton (§2.1).
  - Heute haben Zeitplan und Zeitstrahl eigene Farben außerhalb der Palette (§3). Die dürfen weg.
- **Zoom und Export**
  - Alles wächst mit dem Zoom. Bei **25 %** muss es noch erkennbar sein, bei **200 %** darf es nicht klobig wirken.
  - Sag, was bei 10 % übrig bleibt (die Übersicht großer Boards zeichnet dann nur noch Flächen).
  - Export als PNG, SVG und PDF zeichnet genau wie die Leinwand.
- **Zusammenspiel mit anderen Objekten**
  - Auf Zeitplan und Zeitstrahl liegen oft Notizen, Formen und Verbinder. Zeichne sie so, wie sie heute aussehen (§2.1).
  - Der Zeitplan ist technisch ein Frame mit Zeilen wie eine Swimlane. Er soll sich wie Swimlanes bedienen lassen, darf aber eigenständiger aussehen.
- **Bausteine außerhalb der Leinwand**
  - Kontextleiste, Menüs, Panels und Dialoge sind Nextcloud-Vue-Bausteine: Leisten 44 px hoch (Tablet 52), Knöpfe 44 px, Phosphor Regular 20 px, Radius 12 (Dialoge 16), ein weicher Schatten, kein Rand. Ein eingeschalteter Knopf ist in der Hauptfarbe gefüllt (Standard #00679e) mit weißem Symbol.
  - Ein Datumsfeld darf ein Nextcloud-Datumswähler sein (NcDateTimePicker).
- **Geräte**
  - Desktop mit Maus.
  - Mac mit Safari.
  - Android-Tablet mit Stift (Samsung, Chrome): Bearbeiten mit dem Stift, Schwenken mit dem Finger.
  - Telefon nur ansehen. Zeig, wie ein Zeitstrahl auf einem Telefon (390 × 844) lesbar ist.
  - Ziele für Finger und Stift sind mindestens 44 px groß.
- **Sprachen und Bedienbarkeit**
  - Deutsch und Englisch. Deutsch ist etwa 30 % länger. Den Prototyp bitte auf Deutsch.
  - Datumsformate je Sprache: „9. Nov. 1989“ und „Nov 9, 1989“.
  - Kontrast WCAG 2.2 AA.
  - Alles ist auch mit der Tastatur bedienbar.
- **Dunkelmodus:** Die Leinwand bleibt hell (#f3f2f0), nur die Leisten werden dunkel.

### 2.1 Werte, zu denen der Entwurf passen muss (fest, nicht Teil des Auftrags)

**Leinwand:** Hintergrund #f3f2f0, Text #191b1d, gedämpfter Text #5c5f63. Schrift Arial, "Liberation Sans", Helvetica, sans-serif.

**Palette** (Reihenfolge überall gleich; hell = Fläche mit dunklem Text, kräftig = Linie, Text, Akzent):

| # | Name | hell | kräftig |
|---|---|---|---|
| 1 | Hellblau (Standard) | #a2d9fe | #0275a9 |
| 2 | Türkis | #8fe7e1 | #087c77 |
| 3 | Salbei | #b3e8b3 | #307d37 |
| 4 | Gelb | #faea89 | #7e6f01 |
| 5 | Orange | #febf87 | #a25d04 |
| 6 | Koralle | #ffaaa7 | #c43e45 |
| 7 | Rosa | #f9b7d6 | #b94082 |
| 8 | Lila | #d9b9ee | #9550bb |
| 9 | Indigo | #b9c8fc | #5165d3 |
| 10 | Sand | #e1ceb0 | #816b46 |
| 11 | Weiß | #ffffff | – |
| 12 | Grau | #e0e0dd | #6f6f6d |
| 13 | Schwarz | #191b1d | #191b1d |

**Objekte, wie sie heute aussehen:**
- **Notiz:** 200 × 200, Radius 6, Standard Hellblau; Schatten nah 0/1/2 Schwarz 10 % und fern 0/5/14 Schwarz 9 %; eine Kante 1 im kräftigen Ton mit 18 %; Eselsohr unten rechts; Text Arial 22, mittig, Innenabstand 18.
- **Form:** Rand #3d4044, 2 breit, Ecken Radius 4, Weiß als Standard, mit Farbe Ton in Ton (Fläche hell, Rand kräftig), kein Schatten.
- **Verbinder:** eckig mit runden Knicken (Radius 10), #3d4044, 2 breit, gefülltes Dreieck als Spitze, Beschriftung als weiße Plakette.
- **Frame:** Rand im kräftigen Ton seiner Fläche, Radius 8, Fläche Weiß oder ein heller Ton; der Titel steht in einem Reiter oben links (40 hoch, Arial 22, halbfett), eine Umrisslinie läuft um Reiter und Frame wie bei einer Karteikarte.
- **Swimlanes:** Kopfspalte 48 breit, darin der Bahnname gedreht (−90°), fett 16; Bahnen leicht getönt, feine Trenner.
- **Auswahl:** Umriss 2 px in der Hauptfarbe, 4 px außerhalb; runde weiße Griffe 12 px (Stift/Finger 16) mit Rand in der Hauptfarbe; „+“-Knöpfe als gefüllter Kreis 24 px mit weißem Plus.

## 3. Heutiger Stand (Stand Code 06.12.2026)

Bilder: `screenshots/heute/` (Desktop 1440 × 900, deutsch). Eine Liste folgt in §3.3.

### 3.1 Zeitplan heute (Z0)

- **Anlegen**
  - Werkzeug „Frame“ (F), Variante „Zeitplan“ wählen.
  - Ein Klick legt 12 Wochen ab dem Montag dieser Woche an, mit den Zeilen „Zeile 1“ bis „Zeile 3“.
  - Ziehen legt so viele ganze Einheiten an, wie die gezogene Breite fasst.
- **Achse**
  - 56 hoch, über den Zeilen und rechts der Kopfspalte.
  - Jede Einheit ist 80 breit. Einheiten: Tag, Woche, Monat.
  - Jede Einheit trägt ihren Namen, darüber steht Monat oder Jahr, wo er wechselt.
  - Schrift Arial 13.
  - Dünne Linien trennen die Einheiten (Deckkraft 0,45).
  - Eine rote Linie (#c43e45) markiert heute.
- **Zeilen**
  - 100 hoch, Kopfspalte wie bei Swimlanes, der Name fett.
  - Umbenennen, hinzufügen, verschieben, Größe ändern und löschen geht wie bei Swimlanes: Rechtsklick-Menü, Kopf ziehen, „+“ unter dem Frame.
- **Balken**
  - Nur über **Rechtsklick in eine Zeile → „Balken hinzufügen“** (auf dem Tablet langes Drücken).
  - 2 Einheiten lang, 40 hoch.
  - Hellblau #a2d9fe mit Rand #0275a9, Text wie bei einer Form.
  - Ziehen rastet auf Einheiten ein. Die Eckgriffe ändern Anfang und Ende (mindestens 1 Einheit).
  - **Ein Balken zeigt nirgends sein Datum.** Es steht nur im CSV-Export.
- **Meilensteine**
  - Ebenfalls nur per Rechtsklick.
  - Raute 32 × 32 in #5165d3, Text daneben. Rastet auf die Mitte einer Einheit ein.
- **Einstellungen:** „Zeitplan“ in der Kontextleiste des ausgewählten Frames setzt Startdatum und Einheit. Die Balken behalten dabei ihre Daten.
- **Sonst**
  - Verbinder zwischen Balken gehen, aber sie bedeuten nichts: Wer einen Balken verschiebt, verschiebt die Nachfolger nicht.
  - Eine Notiz auf dem Zeitplan wird flach (240 × 80).
  - „Als CSV exportieren“ steht im Menü.

### 3.2 Zeitstrahl heute (C0)

- **Anlegen**
  - Werkzeug „Frame“ (F), Variante „Zeitstrahl“ wählen.
  - Ein Klick legt 12 Jahre ab vor zehn Jahren an, 360 hoch.
  - Eine waagrechte Linie (#3d4044, 2 px) liegt auf halber Höhe.
  - Darunter stehen Striche und Daten in Arial 12. Eine rote Linie (#e03131) markiert heute.
- **Einstellungen**
  - Die Kontextleiste setzt Start (getippt: „1989-11-09“, „1492“ oder „44 v. Chr.“) und Einheit: Tag, Woche, Monat oder Jahr.
  - Das Rechtsklick-Menü wechselt zwischen „Gleichmäßige Abstände“ und „Logarithmische Abstände“.
  - Logarithmisch zählt von rechts (heute) zurück: 1, 10, 100 … Jahre gleich breit. Ereignisse nach dem rechten Ende liegen auf einer leicht getönten Fläche „Zukunft“.
- **Ereignisse**
  - Nur über **Rechtsklick auf die Linie → „Ereignis hinzufügen“**.
  - Eine Karte 160 × 72, gelb #fff3bf mit Rand #b35c00.
  - Oben steht das Datum (20 hoch), darunter der Text.
  - Ein Stiel (48) führt zu einem Punkt auf der Linie.
  - Neue Karten liegen abwechselnd oben und unten. „Karte auf die andere Seite“ dreht eine um.
  - **Nur Text, eine Größe, eine Farbe.** Kein Bild, kein Symbol, keine Kategorie.
  - Karten können sich überdecken, nichts weicht aus.
- **Zeiträume**
  - Rechtsklick → „Zeitraum hinzufügen“.
  - Ein Band 20 hoch, grün #b2f2bb mit Rand #2b8a3e.
  - Überlappende Bänder stapeln sich unter der Linie.
- **Datum ändern**
  - Ziehen entlang der Linie nimmt das Datum unter dem Punkt (gerundet).
  - Oder in der Kontextleiste tippen.
- **Sonst**
  - Daten reichen bis in Jahrmillionen v. Chr. („65 Mio. v. Chr.“).
  - CSV-Export.
  - Notizen, Bilder und Verbinder liegen frei darauf, nichts hängt an einem Ereignis.

### 3.3 Bilder

| Bild | Zeigt |
|---|---|
| `01-zeitplan-leer.png` | Neuer Zeitplan per Klick: 12 Wochen, „Zeile 1–3“, rote Heute-Linie |
| `02-zeitplan-voll.png` | „Website-Relaunch“: 5 Zeilen, 7 farbige Balken, Meilensteine „Design-Freigabe“ und „Go-live“, ein Verbinder |
| `03-zeitplan-auswahl.png` | Ein Balken ausgewählt; die Kontextleiste zeigt Farbe, Kommentar und „…“, aber kein Datum |
| `04-zeitplan-kontextmenue.png` | Rechtsklick in eine Zeile: rund 25 Einträge, Zeile, Zeitplan und Export gemischt |
| `05-zeitplan-einstellungen.png` | Frame ausgewählt, Feld „Zeitplan“ offen: Startdatum, Tag/Woche/Monat |
| `06-zeitstrahl-leer.png` | Neuer Zeitstrahl per Klick: Jahre 2016–2028 |
| `07-zeitstrahl-voll.png` | „Die Wende 1989/90“ (Einheit Monat): 8 Ereignisse oben und unten, 3 Zeiträume |
| `08-zeitstrahl-auswahl.png` | Ereignis „Mauerfall“ ausgewählt mit Kontextleiste |
| `09-zeitstrahl-kontextmenue.png` | Rechtsklick auf die Linie: Ereignis/Zeitraum hinzufügen, Abstände, CSV |
| `10-zeitstrahl-log.png` | Logarithmisch von 65 Mio. v. Chr. bis 2040, graue Fläche „Zukunft“ |
| `11-zeitstrahl-einstellungen.png` | Feld „Zeitstrahl“ offen: Start, Tag/Woche/Monat/Jahr |
| `12-zeitplan-tablet.png` | Tablet 820 × 1180: der ganze Zeitplan bei 72 %, Hinweis „nur ansehen und abstimmen“ |

### 3.4 Was auffällt

1. **Versteckt:** Beide sind nur Varianten des Frame-Werkzeugs. Niemand sucht einen Projektplan unter „Frame“.
2. **Rechtsklick-Pflicht:** Balken, Meilensteine, Ereignisse und Zeiträume entstehen nur über das Rechtsklick-Menü. Auf dem Tablet geht das nur mit langem Drücken. Es gibt keinen sichtbaren Hinweis, dass es geht.
3. **Daten unsichtbar (Zeitplan):** Man sieht nicht, von wann bis wann ein Balken geht. Beim Ziehen gibt es keine Rückmeldung.
4. **Einheitsgrau (Zeitplan):** Raster, Zeilen und Balken wirken wie eine Tabellenkalkulation. Alle Balken sind gleich blau.
5. **Arm an Inhalt (Zeitstrahl):** Ein Ereignis ist ein gelber Zettel mit Text. Es gibt keine Bilder, keine Symbole, keine Wichtigkeit und keine Kategorien.
6. **Kollisionen (Zeitstrahl):** Ereignisse mit nahen Daten überdecken sich.
7. **Zeiträume abseits:** Sie liegen als dünne Bänder unter der Linie, statt die Zeit sichtbar zu gliedern.
8. **Zwei Namen, die sich verwechseln lassen:** „Zeitplan“ und „Zeitstrahl“.

Beim Aufnehmen der Bilder fiel außerdem auf:

9. **Überladenes Rechtsklick-Menü** (`04`): Zeilen-, Zeitplan- und Export-Einträge stehen gemischt. „Als CSV exportieren“ und „Als CSV speichern“ stehen nebeneinander.
10. **Uneinheitliche Begriffe und Maße:**
    - Der Knopf unter dem Zeitplan heißt „+ Bahn“, das Menü sagt „Zeile“.
    - Später hinzugefügte Zeilen sind doppelt so hoch wie die ersten (`02`).
11. **Balkentext:** Die Schrift schrumpft je nach Textlänge. Lange Namen werden winzig, kurze bleiben groß (`02`).
12. **Datumsfelder:**
    - Der Start des Zeitplans erscheint im US-Format (11/30/2026).
    - Der Start des Zeitstrahls erscheint als rohes ISO-Datum.
13. **Zeitstrahl, gleichmäßig:** Daten vor dem Start stapeln sich stumm am linken Rand. Die Linie wächst nur nach rechts, man muss also wissen, dass man zuerst den Start setzt.
14. **Zeiträume:** Ein „von“ nach dem bisherigen „bis“ wird stumm verworfen.
15. **Kein freier Platz:** Auf einer vollen Linie findet man kaum eine Stelle für den Rechtsklick.
16. **Überdeckung:**
    - Zeitraum-Bänder liegen auf der Achse und verdecken deren Daten (`07`).
    - Karten ragen über den Rand des Frames hinaus (`07`, `10`).

## 4. Was bleibt

- Echte Kalenderdaten. Beim Zeitplan gelten Tag, Woche und Monat. Beim Zeitstrahl gelten zusätzlich Jahr, sehr alte Daten und logarithmische Abstände.
- Startdatum oder Einheit ändern hält alle Daten fest.
- Zeilen des Zeitplans bedienen sich wie Swimlanes.
- CSV-Export.
- Rückgängig, Mehrbenutzer-Bearbeitung und Sperren funktionieren wie bei allen Objekten.

## 5. Ideen für neue Funktionen

Zeig sie, wo sie zu einer Variante passen. Lass sie weg, wo sie stören. Sag jeweils, ob sie nötig sind oder nur „schön zu haben“.

### Zeitplan (Z)

- **Z-a Balken ziehen:** In einer leeren Zeile zieht man einen Balken einfach auf. Beim Überfahren zeigt ein blasser Geisterbalken mit „+“, wo er entsteht.
- **Z-b Daten sichtbar:** Beim Ziehen steht eine Plakette mit „3. – 14. März · 2 Wochen“. Am ausgewählten Balken stehen Start, Ende und Dauer als Felder in der Kontextleiste, mit Datumswähler.
- **Z-c Fortschritt:** Jeder Balken bekommt 0–100 %, als dunklere Teilfüllung gezeigt.
- **Z-d Verantwortlich:** Ein Name oder Avatar am Balken, zum Beispiel aus den Personen des Boards.
- **Z-e Abhängigkeiten:** Ein Verbinder vom Ende eines Balkens zum Anfang eines anderen gilt als „danach“. Optional schiebt das Verschieben die Nachfolger mit. Eine Warnung erscheint, wenn ein Nachfolger vor seinem Vorgänger beginnt.
- **Z-f Phasen:** Zeilengruppen mit einem Sammelbalken, der von Anfang bis Ende seiner Zeilen reicht. Auf- und zuklappbar?
- **Z-g Achse:**
  - Einheit direkt am Achsenkopf umschalten. Zur Wahl stehen Tag, Woche, Monat und **Quartal**.
  - Kalenderwochen anzeigen.
  - Wochenenden getönt.
  - Die Heute-Linie mit Beschriftung.
  - Die Achse wächst, wenn man über das Ende hinaus zieht.
- **Z-h Meilensteine:** Das Datum steht sichtbar am Meilenstein. Optional gilt der Meilenstein über alle Zeilen als senkrechte Linie, etwa für „Launch“.
- **Z-i Tabelle links (Gantt-Raster):** Wahlweise eine Spalte mit Start, Ende und Dauer je Zeile, zum Tippen statt Ziehen.

### Zeitstrahl (C)

- **C-a Ereignisarten:**
  - **Punkt:** nur Punkt und kurzer Titel auf der Linie, für viele kleine Daten.
  - **Karte:** Titel, Datum und Text.
  - **Bildkarte:** ein Bild oben, dann Titel und Datum.
  - **Großes Ereignis:** groß und hervorgehoben, für die zwei, drei wichtigsten Momente.
- **C-b Symbol und Farbe je Ereignis:** Phosphor-Symbole und die Palette, etwa Flagge, Stern, Person oder Glühbirne.
- **C-c Kategorien:**
  - Ereignisse gehören zu einer Kategorie mit Farbe und Namen, etwa Politik, Technik oder Kultur.
  - Eine Legende steht am Zeitstrahl.
  - Wahlweise bekommt jede Kategorie eine **eigene Spur**, also mehrere parallele Linien.
- **C-d Kein Überdecken:** Karten mit nahen Daten weichen automatisch in Etagen aus. Sie bleiben über einen Stiel mit ihrem Punkt verbunden.
- **C-e Epochen statt Bänder:** Zeiträume als getönte Abschnitte hinter der Linie oder als breite farbige Abschnitte der Linie selbst, mit großem Namen. Das ist zum Beispiel für „Kalter Krieg“ gedacht.
- **C-f Unsichere Daten:** „um 1500“, „1950er“, „ca. 3000 v. Chr.“, sichtbar als unscharfer Punkt oder als Klammer.
- **C-g Senkrecht:** Ein Zeitstrahl kann auch von oben nach unten laufen, gut fürs Telefon und für Lebensläufe.
- **C-h Durchklicken:** Ein Vorführmodus geht Ereignis für Ereignis durch, wie „Frames als Folien“.
- **C-i Text verlinken:** Ein Ereignis kann einen Link oder eine Quelle tragen.

## 6. Abläufe, die als Bildfolge zu zeigen sind (Teil I)

1. **Anlegen:** Wo finde ich Zeitplan und Zeitstrahl? Zeig Varianten:
   - **I1:** eigenes Werkzeug „Zeit“ in der Werkzeugleiste mit beiden Arten als Bild;
   - **I2:** eine Galerie „Einfügen“ für alle Diagramme (Tabelle, Mindmap, Swimlanes, Zeitplan, Zeitstrahl, Organigramm) mit Vorschaubild und einem Satz Erklärung;
   - **I3:** dein Vorschlag.

   Danach jeweils: Was sieht man direkt nach dem Anlegen? Ein leerer Zeitplan soll zeigen, was man als Nächstes tun kann, etwa mit einer Geisterzeile „Zieh hier einen Balken auf“.
2. **Zeitplan:**
   - einen Balken anlegen, benennen und auf das richtige Datum bringen;
   - die Dauer ändern;
   - einen Meilenstein setzen;
   - eine Zeile hinzufügen.
3. **Zeitplan:** die Einheit von Woche auf Monat umstellen. Was passiert mit den Balken?
4. **Zeitstrahl:** ein Ereignis mit Bild und Datum anlegen, und zwar **ohne Rechtsklick**.
5. **Zeitstrahl:** einen Zeitraum aufziehen und benennen.
6. **Zeitstrahl:** 15 Ereignisse in 20 Jahren, davon 5 in einem Jahr. Wie bleibt das lesbar?
7. **Tablet mit Stift:** Abläufe 2 und 4 ohne Maus und ohne Rechtsklick.
8. **Telefon:** einen Zeitstrahl mit 10 Ereignissen ansehen.

## 7. Beispielinhalte für den Prototyp

- **Zeitplan „Website-Relaunch“**
  - Woche als Einheit, 16 Wochen ab 5. Jan. 2027.
  - Zeilen „Konzept“, „Design“, „Entwicklung“, „Inhalte“, „Test“ und „Launch“.
  - 8 Balken, 2 Meilensteine („Design-Abnahme“, „Go-live“).
  - Zwei Abhängigkeiten.
  - Fortschritt bei den ersten drei Balken.
- **Zeitstrahl „Deutsche Geschichte nach 1945“**, Einheit Jahr, 1945–2025.
  - Ereignisse: Kriegsende (8. Mai 1945), Grundgesetz (23. Mai 1949), Mauerbau (13. Aug. 1961), Mondlandung (20. Juli 1969), Mauerfall (9. Nov. 1989, mit Bild), Wiedervereinigung (3. Okt. 1990), Euro als Bargeld (1. Jan. 2002), Corona-Lockdown (22. März 2020).
  - Zeiträume: „Besatzungszeit“ 1945–1949, „Teilung“ 1949–1990, „Kalter Krieg“ 1947–1991.
  - Kategorien: Politik, Gesellschaft, Technik.
- **Zeitstrahl logarithmisch „Erdgeschichte“:** Dinosaurier sterben aus (65 Mio. v. Chr.), erste Menschen (300 000 v. Chr.), Kolumbus (1492), Mondlandung (1969), heute, Ziel 2050.

## 8. Glossar

- Zeitplan = Timeline
- Zeitstrahl = Chronology
- Balken = bar
- Meilenstein = milestone
- Zeile = row
- Ereignis = event
- Zeitraum = period
- Einheit = unit
- Achse = axis
- Kontextleiste = context bar
- Rechtsklick-Menü = right-click menu

Darf umbenannt werden? Ja: Wenn ein Name klarer ist, schlag ihn vor, etwa „Projektplan“ statt „Zeitplan“.
