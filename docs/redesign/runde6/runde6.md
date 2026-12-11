# Knorke, Runde 6: Zeitplan und Zeitstrahl

Stand 06.12.2026. Gehört zu `runde6.html`. Die Seite läuft ohne Internet.

**Entschieden am 06.12.2026:** Die Empfehlung gilt so, wie sie unten steht: Z1 (mit Meilenstein über alle Zeilen aus Z3 und Tabelle aus Z2 als Ansicht), C1 (C2 als Ansicht „Spuren“, C3 auf dem Telefon) und I3. Alle Punkte F1–F14 gelten wie empfohlen. Es sind keine Gestaltungsfragen mehr offen. Für die Umsetzung: `UEBERGABE-implementierung-zeit.md`.

- **Anker:**
  - `#Z`, `#Z0` … `#Z3` für den Zeitplan;
  - `#C`, `#C0` … `#C3` für den Zeitstrahl;
  - `#I`, `#I1` … `#I3` für das Anlegen (Ablauf 1);
  - `#A`, `#A0` (zum Ausprobieren), `#A2` … `#A8` für die Abläufe 2–8;
  - `#E` für die Empfehlung.
- **Bauen:** `node src6/build.mjs` schreibt `runde6.html`. Symbole liegen in `quellen/phosphor-regular/` (Phosphor Regular, MIT), Bilder in `bilder/`. Beides wird beim Bauen eingebettet.
- **Prüfen:** `node src6/check.mjs`.

## Wie geprüft

`src6/check.mjs` führt die Seite mit einer Canvas-Nachbildung aus. Sie rechnet jede Zeichenoperation mit Verschiebung, Zoom, Drehung und Clip nach.

**Ergebnis:**
- 24 Ansichten mit 96 Kacheln laufen ohne Skriptfehler. Jede Ansicht trägt ihr großes Kürzel.
- Keine Kachel ist leer.
- In keiner eingepassten Kachel ragt Text über den Rand.
- In den Varianten Z1–Z3 und C1–C3 liegt **kein Text über anderem Text**.

**Verbleibende Meldungen** der Prüfung sind gewollt:
- Leisten, Menüs, Dialoge und das Telefon-Blatt liegen mit deckender Fläche über der Leinwand.
- C0 und der erste Schritt von A6 zeigen den heutigen Zustand, in dem sich Karten überdecken.

Pixelgenau gesehen habe ich die Seite nicht. **Bitte einmal in Chromium und Safari ansehen.** Das gilt vor allem für A0 (zum Ausprobieren) und das Telefon (A8).

**Bilder (echt, lokal):**
- **Mauerfall:** „Berlin, Checkpoint Charlie, Nacht des Mauerfalls“. Bundesarchiv, Bild 183-1989-1110-018, Foto Klaus Oberst, CC BY-SA 3.0 DE.
- **Mondlandung:** „Aldrin Apollo 11“, NASA, gemeinfrei.
- Beide stammen von Wikimedia Commons. Die Quelle steht auf der Seite und auf dem Telefon-Blatt.

## Was sich überall ändert (gilt für jede Variante)

1. **Sichtbar statt Rechtsklick.**
   - **Überfahren zeigt, was geht:**
     - im Zeitplan ein blasser Balken mit „+“;
     - auf der Linie des Zeitstrahls ein „+“ mit Datum.
   - **Ziehen legt an, und eine Plakette nennt die Daten.**
   - **Kontextleiste:** Sie hat „Balken“ und „Meilenstein“ beziehungsweise „Ereignis“ und „Zeitraum“ als Knöpfe.
   - **Stift:** Ein Tipp zeigt dieselben Knöpfe auf der Leinwand, 44 hoch.
   - **Rechtsklick:** Das Menü bleibt als Abkürzung, aber kein Schritt braucht es.
2. **Daten sichtbar.**
   - Am Balken stehen Name und Daten.
   - In der Kontextleiste stehen Start, Ende und Dauer als Felder mit Datumswähler.
   - Beim Ziehen zeigt eine Plakette zum Beispiel „8.–26. Feb. · 3 Wochen“.
3. **Nur Palette.** Die Sonderfarben von heute fallen weg:
   - #fff3bf, #b35c00, #b2f2bb, #2b8a3e, #e03131 und #5165d3 als Meilenstein-Farbe.
   - Heute ist überall Koralle kräftig (#c43e45).
4. **Ein Begriff:**
   - „Zeile“ statt „Bahn“;
   - alle Zeilen gleich hoch;
   - Datumsfelder im Format der Sprache.
5. **Name:** „Zeitplan“ heißt künftig **„Projektplan“** (F1).

## Teil Z: Zeitplan

Alle Varianten zeigen §7 „Website-Relaunch“:
- 16 Wochen ab KW 1 2027;
- 8 Balken, 2 Meilensteine, 2 Abhängigkeiten;
- Fortschritt bei den ersten drei Balken;
- Stand im Beispiel ist der 1. Feb. 2027, damit die Heute-Linie im Plan liegt.

**Z0 heute.**
- Graue Achse und gedrehte Zeilennamen.
- Alle Balken haben dieselbe blaue Kante. Die Schrift schrumpft mit der Namenslänge.
- Kein Datum am Balken, Meilensteine ohne Datum.

**Z1 Ruhig und farbig.**
- **Zeilen:**
  - Jede Zeile hat eine Palettenfarbe, ihre Balken tragen sie.
  - Die Zeilennamen stehen waagrecht in einer Kopfspalte (176 breit).
- **Balken:** Im Balken stehen Name (14 fett) und Daten (12).
- **Linien:** Nur die Monatsgrenzen sind deutlich, Wochenlinien sind haarfein.
- **Für:**
  - Daten ohne Klick lesbar.
  - Ruhig, passt zu Formen F4 und Swimlanes.
  - Lange Zeilennamen passen.
- **Wider:**
  - 1-Wochen-Balken tragen den Namen daneben.
  - Zeilen sind 80 hoch.

**Z2 Projektplan mit Tabelle.**
- **Aufbau:**
  - Links stehen Vorgang, Start, Ende und Dauer zum Tippen (Z-i).
  - Phasen haben einen Sammelbalken (Z-f).
  - Jeder Vorgang hat eine eigene schmale Zeile.
- **Für:**
  - Exakt, schnell mit der Tastatur.
  - Phasen lassen sich zuklappen.
- **Wider:**
  - Wirkt am meisten nach Tabellenkalkulation.
  - Der Name steht nicht am Balken.
  - Doppelt so viele Zeilen.

**Z3 Roadmap zum Zeigen.**
- **Aufbau:**
  - Getönte Bahnen, Monate groß über der Achse.
  - Pillen-Balken, deren erledigter Teil kräftig gefüllt ist.
  - Verantwortliche als Kreis (Z-d).
  - „Go-live“ läuft als gestrichelte Linie über alle Bahnen (Z-h).
- **Für:**
  - Am lebendigsten, gut für Präsentationen.
  - Fortschritt fällt sofort auf.
- **Wider:**
  - Viel Farbe; neben vielen Notizen kann es laut werden.
  - Die Daten stehen neben dem Balken.

## Teil C: Zeitstrahl

Alle Varianten zeigen §7 „Deutsche Geschichte nach 1945“:
- Einheit Jahr;
- 8 Ereignisse, 3 Zeiträume;
- Kategorien Politik (Koralle), Gesellschaft (Salbei) und Technik (Indigo).

**C0 heute.**
- Gelbe Zettel mit Text.
- Grüne Bänder verdecken die Jahreszahlen.
- Kriegsende und Grundgesetz sowie Mauerfall und Wiedervereinigung überdecken sich.

**C1 Epochen auf der Linie.**
- **Epochen (C-e):**
  - Die Linie selbst ist in Epochen gefärbt, mit großem Namen.
  - Überlappendes wie der „Kalte Krieg“ liegt als Klammer darunter.
- **Ereignisse:**
  - Vier Arten: Punkt, Karte, Bildkarte und großes Ereignis (C-a).
  - Jedes hat ein Symbol und die Farbe seiner Kategorie (C-b, C-c).
  - Karten weichen in Etagen aus und bleiben am Stiel (C-d).
- **Für:**
  - Reich und trotzdem geordnet.
  - Nichts überdeckt sich mehr.
  - Bilder machen Momente wiedererkennbar.
- **Wider:**
  - Braucht Höhe, wenn viele Karten dicht liegen.
  - Überlappende Epochen brauchen eine zweite Ebene.

**C2 Spuren je Kategorie.**
- **Aufbau:**
  - Jede Kategorie hat eine eigene Linie.
  - Ereignisse sind Punkte mit Titel daneben, Bilder klein.
  - Epochen sind getönte Abschnitte hinter allen Spuren.
- **Für:**
  - Themen lassen sich vergleichen.
  - Bleibt bei vielen Ereignissen ruhig.
- **Wider:**
  - Wenig Platz für Bilder und Text.
  - Mit nur einer Kategorie wirkt es leer.

**C3 Senkrecht erzählt.**
- **Aufbau:**
  - Die Zeit läuft von oben nach unten (C-g).
  - Lücken über 8 Jahre werden gestaucht und beschriftet („12 Jahre später“).
- **Für:**
  - Liest sich wie eine Geschichte; ideal fürs Telefon und für Lebensläufe.
- **Wider:**
  - Nicht maßstabsgetreu.
  - Nimmt auf dem Board viel Höhe ein.

**Logarithmisch (in C1 gezeigt): „Erdgeschichte“.**
- Jede Stufe ist 128 breit und zehnmal so weit zurück.
- Die Stufen tragen echte Namen („10 000“) statt Hochzahlen.
- „Heute“ ist markiert, die Zukunft getönt, die Linie dorthin gestrichelt.

## Teil I: Anlegen (Ablauf 1)

| | I1 Werkzeug „Zeit“ | I2 Galerie „Einfügen“ | I3 Galerie + Startkarte |
|---|---|---|---|
| Weg | Werkzeugleiste, Taste Z, Menü mit beiden Arten als Bild | Knopf „Einfügen“ öffnet sechs Diagramme mit Vorschau und einem Satz | wie I2; das Objekt fragt einmal Ab/Einheit/Länge (Zeitstrahl: Von/Bis/Einheit) |
| Für | am schnellsten, eine Taste | ein Ort für alle Diagramme, wächst mit | kein leerer Zeitstrahl in der falschen Zeit, Datum gleich im richtigen Format |
| Wider | ein Werkzeug mehr | ein Klick mehr | ein Schritt mehr (überspringbar) |

**Was man direkt nach dem Anlegen sieht:**
- **Zeitplan:**
  - Eine Geisterzeile „Zieh hier einen Balken auf“.
  - „+ Zeile“ unten.
  - Die Einheit als Knopf am Achsenkopf.
  - Die Kontextleiste mit „Balken“ und „Meilenstein“.
- **Zeitstrahl:**
  - Ein Hinweis „Klick auf die Linie: Ereignis · Entlang ziehen: Zeitraum“.
  - Beide Enden lassen sich ziehen („früher“, „später“).

## Teil A: Abläufe

| Ablauf | Kern |
|---|---|
| A2 Balken | Überfahren → Geisterbalken. Ziehen → Plakette mit Daten. Loslassen → Name tippen. Ausgewählt → Felder Start/Ende/Dauer mit Datumswähler. Rechter Griff → Dauer (Plakette zählt „+1“). Meilenstein über die Kontextleiste oder Taste M, dann klicken, wo er hin soll. „+ Zeile“ unten. |
| A3 Einheit | Knopf „Woche“ am Achsenkopf → Tag/Woche/Monat/Quartal. Daten bleiben, nichts rastet nachträglich um. Erst beim nächsten Ziehen rastet es auf die neue Einheit, mit Alt frei. |
| A4 Ereignis mit Bild | Linie überfahren → „+“ und Datum. Klick → Karte mit Bildfeld und Name dort, wo Platz ist. Bild aus Dateien, Hochladen oder Ziehen. Oder ein Foto direkt auf die Linie ziehen. |
| A5 Zeitraum | Entlang der Linie ziehen → Fläche mit Plakette „23. Mai 1949 – 3. Okt. 1990 · 41 Jahre“. Name tippen. „Auf der Linie“ oder „Als Klammer“. Ein Ende vor dem Anfang wird getauscht statt verworfen. |
| A6 Viele Ereignisse | Etagen oben und unten. Unter 40 % werden Karten zu Punkten. Was enger als 28 px liegt, wird zu einer Zahl; ein Klick auf die Zahl zoomt hinein. |
| A7 Tablet | Der Stift bearbeitet, der Finger schwenkt und zoomt. Ein Stift-Tipp zeigt Knöpfe auf der Leinwand („Balken hier“, „Ereignis · 9. Nov. 1989“), 44 hoch. Griffe 16, Kontextleiste 52, Datumswähler-Felder 44. |
| A8 Telefon | Immer senkrecht (C3), nur ansehen. Ein Tipp öffnet ein Blatt mit Bild, Text und Quelle. |
| A0 | Zeitplan und Zeitstrahl zum Ausprobieren. Maus, Stift und Tastatur: Tab, ← →, Umschalt + ← →, Enter, Entf. |

## Neue Funktionen: nötig oder schön

| Kürzel | Funktion | Einstufung |
|---|---|---|
| Z-a | Balken aufziehen, Geisterbalken | unverzichtbar |
| Z-b | Daten sichtbar (Plakette, Felder, Datumswähler) | unverzichtbar |
| Z-c | Fortschritt | schön |
| Z-d | Verantwortlich | schön |
| Z-e | Abhängigkeiten mit Warnung (Mitschieben später, F6) | schön |
| Z-f | Phasen mit Sammelbalken | schön (in der Tabellenansicht) |
| Z-g | Einheit am Achsenkopf, Quartal, KW, Heute beschriftet | unverzichtbar (Wochenenden getönt nur bei „Tag“: schön) |
| Z-h | Meilenstein mit Datum; über alle Zeilen | Datum: unverzichtbar, Linie: schön |
| Z-i | Tabelle links | schön (als Ansicht) |
| C-a | Vier Ereignisarten | unverzichtbar |
| C-b | Symbol und Farbe | unverzichtbar |
| C-c | Kategorien und Legende; Spuren | Legende: unverzichtbar, Spuren: schön |
| C-d | Kein Überdecken | unverzichtbar |
| C-e | Epochen auf der Linie | unverzichtbar |
| C-f | Unsichere Daten | schön (nicht gezeigt, F9) |
| C-g | Senkrecht | Telefon: unverzichtbar, Board: schön |
| C-h | Vorführmodus | schön |
| C-i | Link oder Quelle | schön (für Bildquellen wichtig) |
| neu | Zeitstrahl wächst nach beiden Seiten | unverzichtbar |
| neu | Foto auf die Linie ziehen | schön |

## Empfehlung (entschieden)

- **Zeitplan:** **Z1**, dazu aus Z3 der Meilenstein über alle Zeilen (als Schalter) und aus Z2 die Tabelle als Ansicht („Tabelle zeigen“ in der Kontextleiste).
- **Zeitstrahl:** **C1**. C2 ist die Ansicht „Spuren“, C3 kommt automatisch unter 600 px Breite und als Ansicht „Senkrecht“.
- **Anlegen:** **I3**, also die Galerie „Einfügen“ mit Startkarte. Die Taste Z öffnet die Galerie gleich bei „Zeit“.

Alle Maße sind in Leinwand-Einheiten (bei 100 % = px). „Bildschirm“ heißt: Die Größe bleibt bei jedem Zoom gleich.

### Zeitplan (Z1)

| Teil | Wert |
|---|---|
| Frame | Reiter 40 hoch, Arial 22 halbfett; Rand Grau kräftig #6f6f6d, 1,5 (mindestens 1 Bildschirm-px); Radius 8; Fläche Weiß |
| Achse | 64 hoch. Monatszeile: Arial 14 fett #191b1d bei y 16, Name mit Jahr beim ersten Monat und im Januar; nur bei mindestens 48 Breite. Einheitenzeile bei y 46: Tag des Montags Arial 13 #191b1d links, „KW n“ Arial 11 #5c5f63 rechts (Innenabstand 8) |
| Einheit | 80 breit für Tag, Woche, Monat und Quartal. Woche beginnt Montag (ISO, F3) |
| Linien | Monatsgrenze #6f6f6d mit 45 %, Einheitengrenze #e0e0dd mit 75 %, Zeilentrenner #e0e0dd: alle 1 Bildschirm-px |
| Kopfspalte | 176 breit. Farbpunkt r 5 im kräftigen Ton bei x 20; Name Arial 15 fett, links bei x 34, bis 2 Zeilen, sonst „…“ |
| Zeile | 80 hoch, alle gleich; neue Zeilen nehmen die nächste Palettenfarbe |
| Balken | 48 hoch, Radius 8, Fläche hell, Kante kräftig 1,5. Fortschritt: kräftiger Ton mit 32 % von links. Text: Name Arial 14 fett, darunter Daten Arial 12 #191b1d („18. Jan. – 5. Feb. · 60 %“), Innenabstand 12 |
| Balken zu kurz | Text rechts daneben (+10), Daten #5c5f63, gekürzt bis zum nächsten Objekt der Zeile; sonst Name 12 fett im Balken ab 44 Breite; sonst nur beim Überfahren |
| Meilenstein | Raute 22 × 22 #191b1d mit weißer Kante 2; Name 14 fett und Datum 12 #5c5f63 rechts (+8), links, wenn rechts kein Platz. „Über alle Zeilen“: gestrichelt 6/5, 1,5, #191b1d |
| Heute | Linie 2 Koralle kräftig #c43e45 durch Achse und Zeilen; Fähnchen „Heute“ 20 hoch, Radius 10, Arial 12 fett weiß (5,09 : 1), über der Oberkante des Frames |
| Abhängigkeit | Verbinder wie heute (#3d4044, 2, Knick-Radius 10, gefülltes Dreieck) vom Ende zum Anfang. Konflikt: Koralle kräftig, gestrichelt, Symbol „warning“ 20 |
| „+ Zeile“ | Fußzeile 44, Plus 16 und „Zeile“ Arial 14 fett in der Hauptfarbe (6,12 : 1); Überfahren #e3eff6 (5,23 : 1). Nur beim Bearbeiten, nicht im Export |
| Einheit-Knopf | am Achsenkopf rechts in der Kopfspalte, 32 hoch (Bildschirm), Radius 8, #ededeb, Arial 13 fett, Pfeil 14; offen: Hauptfarbe, weiß |
| Geisterbalken | Fläche Hauptfarbe 7 %, Rand gestrichelt 5/4, 1,5 Bildschirm-px, Hauptfarbe; „+“-Kreis 24 (Stift 32) |
| Plakette | #191b1d, Arial 13 fett weiß (17,3 : 1), 28 hoch, Radius 8, 8 über dem Objekt (Bildschirmgrößen) |
| Auswahl Balken | Umriss nach §2.1; Griffe nur links und rechts in der Mitte (Anfang, Ende), 12 (Stift 16) |

### Zeitstrahl (C1)

| Teil | Wert |
|---|---|
| Frame | wie Zeitplan; Legende rechts oben (y 28): Punkt r 6 kräftig, Name Arial 13 |
| Linie | 6 dick, #3d4044; Rand links und rechts 48 |
| Epoche auf der Linie | 28 hoch, Radius 6, kräftiger Ton. Name Arial 14 fett weiß (ab 5,04 : 1), Innenabstand 12; passt er nicht hinein, steht er darunter bei +30, Arial 13 fett im kräftigen Ton |
| Epoche als Klammer | bei +52: Linie 2, Enden 8 hoch, kräftiger Ton; Name und Jahre Arial 13 fett auf weißer Plakette |
| Jahre | Strich 1 × 5 #5c5f63 ab +16; Zahl bei +78. Alle 5 Jahre Arial 12 #5c5f63, Jahrzehnte Arial 13 fett #191b1d. Bei Monat/Tag entsprechend Monate und Tage |
| Punkt auf der Linie | weißer Kreis r 7 (groß 9, Art „Punkt“ 6), Ring 3 im kräftigen Ton der Kategorie |
| Stiel | 1,5, kräftiger Ton; Karte oben 52 über der Linie, unten ab 100; ist die Karte seitlich versetzt, knickt der Stiel 18 vor der Linie |
| Punkt (Art) | Titel Arial 13 fett, Datum Arial 12 #5c5f63, ohne Fläche |
| Karte | 184 × 78, Radius 8, Weiß, Schatten wie Notiz (0/1/2 10 %, 0/5/14 9 %), Kante kräftig 22 %. Zeile 1: Symbol 16 kräftig und Datum Arial 12 #5c5f63; Titel Arial 15 fett, bis 2 Zeilen; Innenabstand 12 |
| Bildkarte | 168 breit; Bild volle Breite im eigenen Seitenverhältnis (oben Radius 8); darunter 58 wie Karte |
| Großes Ereignis | 248 breit, Fläche hell der Kategorie, Kante 50 %; Datum 12 fett, Titel Arial 22 fett, Text Arial 13 (bis 2 Zeilen); mit Bild darüber |
| Etagen | Abstand 12. Erst oben, sonst unten, sonst eine Etage höher. Große Ereignisse bevorzugt oben |
| Dicht | unter 40 % Zoom werden Karten zu Punkten; Abstand unter 28 Bildschirm-px wird eine Zahl (Kreis r 17, #191b1d, Zahl 14 fett weiß) |
| Logarithmisch | Stufe 128 breit, Beschriftung Arial 13 fett; Zukunft Grau hell 70 %, Linie dort gestrichelt 8/6 |
| Senkrecht / Telefon | Linie x 84, 4 dick; Jahr Arial 15 fett rechtsbündig bei x 54; Karten volle Restbreite; Lücken über 8 Jahre gestaucht (4 pro Jahr, höchstens 70), „n Jahre später“ Arial 12 #5c5f63. Unter 600 px Bildschirmbreite immer senkrecht |

### Zoomregeln (beide)

| Zoom | Was bleibt |
|---|---|
| 10 % | Nur Flächen. Zeitplan: Frame, getönte Zeilen (hell 45 %), Balken als Farbblöcke, Rauten. Zeitstrahl: Linie, Epochen als Farbflächen, Ereignisse als gefüllte Punkte. Kein Text, keine Schatten |
| 25 % | Formen und Farben tragen. Text unter 7 Bildschirm-px fällt weg, der Frame-Titel bleibt bis 5 px. Zeitstrahl: Karten als Punkte, nahe Punkte als Zahl, Epochen-Namen, wo sie passen |
| 100 % | alles |
| 200 % | Raster- und Achsenlinien bleiben 1 Bildschirm-px. Kanten (1,5) und Schrift wachsen mit; Bilder werden aus dem Original neu gezeichnet. Bedienelemente (Plakette, Griffe, „+“) bleiben Bildschirmgröße |
| Export | PNG/SVG/PDF zeichnen wie die Leinwand bei 100 %, ohne „+ Zeile“, Einheit-Knopf und Geister |

### Bedienung (beide)

| Tun | Maus | Stift (Tablet) | Tastatur |
|---|---|---|---|
| Balken anlegen | Überfahren, dann klicken (1 Einheit) oder ziehen | tippen → Knopf „Balken hier“, oder ziehen | Zeitplan wählen, B |
| Verschieben | ziehen (rastet; Alt frei) | ziehen | ← → um eine Einheit |
| Dauer | rechten/linken Griff ziehen | Griff ziehen (16) | Umschalt + ← → |
| Datum genau | Feld in der Kontextleiste, Datumswähler | gleich, Felder 44 | Tab ins Feld, tippen |
| Meilenstein | „Meilenstein“ in der Leiste, dann klicken | gleich | M |
| Ereignis | Linie überfahren, klicken | Linie tippen → „Ereignis · Datum“ | Zeitstrahl wählen, E |
| Zeitraum | entlang der Linie ziehen | tippen → „Zeitraum ab hier“, dann Ende tippen | Zeitstrahl wählen, R |
| Bild | ins Bildfeld ziehen, „Aus Dateien“, „Hochladen“, Foto auf die Linie ziehen | „Bild auswählen“ | Enter auf dem Bildfeld |
| Umbenennen | Doppelklick | Doppeltipp | Enter |
| Schwenken / Zoomen | wie heute | **Finger** (Stift bearbeitet nie Finger-Gesten) | wie heute |

## Fragen F1–F14 (entschieden am 06.12.2026: wie empfohlen)

- **F1 Name:** „Zeitplan“ wird „Projektplan“ (englisch „Project plan“), „Zeitstrahl“ bleibt. *Entschieden: ja.* Das beseitigt die Verwechslung aus §3.4 Punkt 8.
- **F2 Anlegen:** I3 allein oder zusätzlich das Werkzeug aus I1? *Entschieden: I3.* Die Taste Z öffnet die Galerie bei „Zeit“. Das Werkzeug „Frame“ behält beide als Verknüpfung.
- **F3 Wochenbeginn:** Das Beispiel „ab 5. Jan. 2027“ ist ein Dienstag. *Entschieden:* Wochen beginnen immer am Montag (ISO-KW), der Start rastet auf den Montag. Im Beispiel ist das der 4. Jan. = KW 1.
- **F4 Ende einer Arbeitswoche:** *Entschieden:* Angezeigt wird der Freitag („bis 5. Feb.“), der Balken füllt bis Montag 0 Uhr. So sehen ganze Wochen ganz aus.
- **F5 Einheit wechseln:** *Entschieden:* Nichts rastet nachträglich um (A3). Erst beim nächsten Ziehen rastet es auf die neue Einheit.
- **F6 Abhängigkeiten:** *Entschieden:* zuerst nur die Warnung. „Nachfolger mitschieben“ später als Schalter in den Einstellungen.
- **F7 Kategorien:** Liste je Zeitstrahl, angelegt beim ersten Wählen einer Kategorie. *Entschieden:* Die Legende erscheint erst ab 2 Kategorien.
- **F8 Telefon:** immer senkrecht unter 600 px Breite? *Entschieden: ja.* Die Ansicht „Linie“ zeigt die waagrechte Form zum Zoomen.
- **F9 Unsichere Daten (C-f):** *Entschieden: später.* Dargestellt würden sie als eckige Klammer um den Punkt mit „um 1500“ im Datum.
- **F10 Bildquelle:** *Entschieden:* ein Feld „Quelle“ unter dem Bild, freiwillig. Sichtbar ist es auf dem Telefon-Blatt und beim Überfahren der Karte.
- **F11 Klick auf die Linie:** *Entschieden:* Die Linie (±12 px) ist immer eine Anlege-Zone. Den Zeitstrahl selbst wählt man am Reiter oder auf freier Fläche.
- **F12 Ziehen in einer leeren Zeile:** *Entschieden:* Im Zeitplan legt Ziehen einen Balken an. Eine Mehrfachauswahl (Lasso) beginnt außerhalb oder mit Umschalt.
- **F13 Zeilennamen bei 25 %:** Sie fallen nach der 7-px-Regel weg. *Entschieden:* so lassen, Farben und Titel tragen. Alternative: Mindestgröße 9 Bildschirm-px, wo Platz ist.
- **F14 Bestehende Zeitpläne und Zeitstrahlen:** *Entschieden:*
  - Beim Laden bekommen bestehende Balken die Zeilenfarbe.
  - Bestehende Zeitraum-Bänder werden Epochen „auf der Linie“. Überlappende werden „als Klammer“ gezeichnet.
  - Alle Daten bleiben.
