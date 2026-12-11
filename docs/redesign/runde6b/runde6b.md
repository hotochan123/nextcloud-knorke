# Knorke, Runde 6b: Zeitstrahl dicht und Rand des Projektplans

Stand 07.12.2026. Gehört zu `runde6b.html`. Die Seite läuft ohne Internet.

**Entschieden am 07.12.2026:** Die Empfehlung gilt so, wie sie unten steht:

- Zeitstrahl: **D3 Lupe**, mit Liste beim Überfahren, Zoomtreppe, Länge nach Inhalt, Anker A1 auf der Kante und Lupen-Grenzen neben dem Band.
- Projektplan: **R3 Angebot am Rand**, mit zweiter Bahn bei Überschneidung; heraus nur über „⋯ → Als Form herauslösen“.
- **F15–F21 gelten wie empfohlen.** F18 bleibt eine Prüfaufgabe im Code.
- Die Wertetabellen unter „Empfehlung (entschieden)“ sind die Vorgabe für die Umsetzung. Sie ergänzen die Tabellen aus `basis/runde6.md`; wo sie sich widersprechen, gilt Runde 6b (siehe „Was sich gegenüber Runde 6 ändert“).
- **Für die Umsetzung:** `UEBERGABE-implementierung-6b.md` (Reihenfolge, Schritte 0–11 mit „Fertig, wenn“, Texte DE/EN).

- **Anker:** `#D`, `#D0` … `#D3` (dichter Zeitstrahl), `#R`, `#R0` … `#R3` (Rand des Projektplans), `#E` (Empfehlung). `#D` und `#R` zeigen die Varianten nebeneinander, immer mit D0/R0 als echtem Bild von heute.
- **Bauen:** `node src6b/build6b.mjs`. Es nimmt die Bausteine aus `basis/src6/` unverändert und ergänzt sie aus `src6b/`.
- **Prüfen:** `node src6b/check6b.mjs`.
- **Alles andere aus Runde 6 bleibt:** Farben, Karten, Linie, Achse und Bedienung (`basis/runde6.md`). Was diese Runde daran ändert, steht unten unter „Was sich gegenüber Runde 6 ändert“.

## Wie geprüft

`src6b/check6b.mjs` führt die Seite mit einer Canvas-Nachbildung aus. Gezeigt werden 11 Ansichten mit 140 Kacheln. Ergebnis:

- **Keine Fehler:**
  - Alle Skripte laufen durch.
  - Keine Kachel ist leer.
  - Kein Text ragt aus einer eingepassten Kachel.
- **Kein Text über Text:** Das gilt für alle Zoom-Kacheln von D1–D3 (100, 70, 45, 30 %, eingepasst, Herbst 1989).
- **Die 104 übrigen Meldungen sind gewollt.** Plaketten, Kontextleisten, Menüs, die Lupe in D2, die Liste beim Überfahren, Zoom-Schilder und die Telefonleiste liegen mit deckender Fläche über der Leinwand. In R1 liegt ein Balken absichtlich auf dem anderen, weil R1 so funktioniert.
- **Maße nachgerechnet:**
  - Keine zwei Karten einer Reihe überlappen sich.
  - Alle Karten und Etiketten liegen bei 100 % und bei 45 % im Frame.

Pixelgenau gesehen habe ich die Seite nicht: Ein Bildschirmfoto ließ sich hier nicht erzeugen. **Bitte einmal in Chromium und Safari ansehen**, vor allem `#D2` (Lupe über der Leinwand) und `#D3` bei 45 %.

---

## Teil D: Zeitstrahl mit vielen Ereignissen dicht beieinander

### Gilt für D1, D2 und D3 gleich

1. **Zoomtreppe statt leerer Kästen (D-f, gegen Punkt 4–6):**
   - **ab 60 %:** Karten;
   - **35–60 %:** Etiketten in Bildschirmgröße. Titel 12 fett, Datum 11; Bildkarten als kleine Vorschau (26 hoch);
   - **unter 35 %:** Übersicht:
     - ein Dichtestreifen, je Jahr ein Stapel Kästchen in Kategoriefarbe, in der Lupe je Quartal;
     - die Epochen;
     - die großen Ereignisse und Bildkarten als Namen;
     - je dichter Stelle ein Schild „1989–1990 · 11 Ereignisse“.
   - Nie mehr leere Kästen, nie mehr ein nackter Strich.
2. **Länge nach Inhalt (D-h, Punkt 8):**
   - Die Linie endet zu Beginn der Einheit nach dem letzten Ereignis. Bei „Herbst 1989“ ist das der 1. Jan. 1990, heute der 1. Sept. 1990.
   - Ein gestricheltes „später“ (30 lang, Text 12 #5c5f63) zeigt, dass man die Linie verlängern kann.
3. **Schrift liegt über Stielen (Punkt 7):** Jahreszahlen, Klammer- und Epochennamen stehen auf weißem Grund (3 Innenabstand). Stiele laufen darunter durch.
4. **Eine Epoche auf der Linie, weitere als Klammer:**
   - So steht es schon in F14 von Runde 6. Bei „Deutsche Geschichte“ liegt die Bonner Republik auf der Linie, Wirtschaftswunder und Kalter Krieg als Klammern darunter.
5. **Anker auf der Kante (A1, nachgereicht am 07.12.2026):**
   - Der runde Anker aus Runde 6 saß mitten auf der Linie und stanzte Löcher in die Epoche.
   - Neu ist ein gefüllter Punkt in Kategoriefarbe, dessen Mitte genau auf der Kante zur Karte hin liegt. Der Stiel endet dort, das Band bleibt durchgehend.
   - Verglichen auf `#D` unter „Anker der Ereignisse“: A0 Kreis mittig (heute), A1 Punkt auf der Kante (Empfehlung), A2 Kerbe quer durchs Band.
   - A2 ist sehr genau, schneidet das Band aber in Streifen, und ein Koralle-Strich verschwindet auf einer Koralle-Epoche.
6. **Stiele knicken schräg (gegen Punkt 2):**
   - 8 senkrecht aus der Karte, dann schräg bis 6 vor die Linie.
   - Je Seite gibt es genau eine Kartenreihe, und alle Karten einer Reihe enden auf gleicher Höhe. Darum kreuzen sich Stiele nie, weder untereinander noch mit Karten.

### D0 heute

- Türme bis acht Etagen; Frame 1430 hoch (Bilder 13b, 16).
- Stiele laufen durch fremde Karten (13, 14, 17).
- Leere Kästen bei 45 % (12); angeschnittene Zahlenkreise bei 30 % (11).
- Eingepasst nur ein Strich (10).

### D1 Fächer

Die Linie bleibt maßstabsgetreu. Wo es eng wird, stehen die Karten in je einer Reihe oben und unten nebeneinander, dort als kompakte Karten mit Datum und Titel. Schräge Stiele führen zum Punkt.

- **Für:**
  - Alles ist ohne Klick zu sehen.
  - Der Maßstab stimmt überall.
  - Der Frame ist flach.
- **Wider:**
  - Karten rutschen weit von ihrem Punkt weg: bis 450 bei „Deutsche Geschichte“ und bis 530 bei „Herbst 1989“. Die Stiele werden dann lang und flach.
  - Eng liegende Punkte werden zu schmalen Strichen („Kamm“), weil sie sich sonst überdecken.
  - Bei „Herbst 1989“ ist der Frame breiter als die Linie (1468 statt 416).

### D2 Gruppe

Ab 4 Ereignissen auf engem Raum (Abstand unter 36 bei 100 %) entsteht eine Sammelkarte, zum Beispiel „Mai 1989 – Okt. 1990 · 9 Ereignisse“. Sie zeigt die ersten drei Titel und „+ 6 weitere · aufklappen“.

- Große Ereignisse und Bildkarten bleiben eigene Karten.
- Auf der Linie zeigt eine weiße Klammer den Zeitraum der Gruppe.
- Ein Klick öffnet eine Lupe über der Leinwand, in der alle Karten nebeneinander stehen. Esc schließt sie.

- **Für:**
  - Am ruhigsten.
  - Die Zahl sagt sofort, wo viel passiert.
  - Große Momente bleiben sichtbar.
- **Wider:**
  - Nicht alles ist ohne Klick zu sehen.
  - Bearbeiten in der Gruppe braucht einen Schritt mehr.
  - „Gruppe“ ist ein neuer Begriff.
  - Ein neues Ereignis in der Gruppe verschwindet in der Zahl; deshalb öffnet sich die Lupe beim Anlegen von selbst.

### D3 Lupe auf der Linie

Dichte Abschnitte werden 2- bis 8-fach gedehnt. Man erkennt das an drei Dingen:

- ein grauer Streifen über die ganze Höhe;
- an Anfang und Ende eine gestrichelte Grenze mit Bruchzeichen „//“ oben; Linie und Epoche bleiben frei;
- eine feinere Achse: Quartale statt Jahre, Wochen statt Monate.

In der Lupe stehen die Karten nah an ihrem Punkt; was noch eng ist, rückt wie in D1 zur Seite.

- **Für:**
  - Alles ist sichtbar, Stiele sind kurz: höchstens 110 Versatz bei „Deutsche Geschichte“.
  - In der Lupe ist ein Tag 13 px breit, ein neues Ereignis trifft man aufs Datum genau.
  - Die Übersicht zeigt, wo die Lupen liegen.
- **Wider:**
  - In der Lupe weicht der Maßstab ab. Das ist markiert, muss man aber verstehen.
  - Der Frame wird breiter (+800 bei „Deutsche Geschichte“).
  - Wenn sich die Ereignisse ändern, kann sich die Lupe ändern (F16).

### Höhe und Breite der Frames

| | Deutsche Geschichte | Herbst 1989 |
|---|---|---|
| D0 heute | 6496 × **1430** | 1056 × **1430** |
| D1 Fächer | 6282 × **495** | 1468 × **408** |
| D2 Gruppe | 6282 × **495** | 986 × **478** |
| D3 Lupe | 7082 × **495** | 1468 × **360** |

Die 495 bei „Deutsche Geschichte“ kommen von der Bildkarte „Mauerfall“ (165 hoch) oben. Ohne Bildkarte wären es rund 410. Ein leerer Zeitstrahl ist 360 hoch.

---

## Teil R: Balken bleiben im Projektplan

### Gilt für R1, R2 und R3 gleich

- **Ziehen ändert nur Datum und Zeile:**
  - Kein Ziehen macht aus einem Balken eine Form.
  - Die Plakette spricht am Rand Klartext („Planende“, „Planbeginn“, „Letzte Zeile“, „Neue Zeile“).
- **Bewusst heraus:**
  - Geht nur über „⋯ → Als Form herauslösen“.
  - Die Form behält Name und Daten als Text („Nutzertests · 8.–19. März 2027“).
  - Die Abhängigkeit wird ein Verbinder.
  - Ein Hinweis mit „Rückgängig“ bleibt 8 s stehen.
  - Zurück geht es, indem man die Form auf eine Zeile zieht. Die Plakette sagt dann „Als Balken übernehmen“ (F17).
- **Nebenbei: „Go-live“ zeigt nicht mehr „…“:**
  - Ein Meilenstein „über alle Zeilen“ trägt seinen Namen als Fähnchen oben in der Achse („Go-live · 25. März“, 20 hoch, #191b1d, Arial 12 fett weiß).
  - Neben der Raute steht dann nichts mehr.

### R0 heute

- Balken lassen sich über jeden Rand ziehen. Draußen losgelassen werden sie unbemerkt eine Form (Bilder 22–25).
- Die Plakette zeigt dabei weiter Daten, und ein Balken legt sich auf einen anderen.

### R1 Anschlag

Der Plan hat feste Wände: Anfang, Ende und letzte Zeile. Der Zeiger darf weiter, der Balken nicht. Liegt ein Balken auf einem anderen, gibt es eine Warnung: Koralle-Plakette, gestrichelter Umriss und nach dem Loslassen ein Warnzeichen.

- **Für:**
  - Am einfachsten.
  - Nichts wächst nebenbei.
  - Alle Zeilen bleiben gleich hoch.
- **Wider:**
  - Verlängern geht nur in zwei Schritten.
  - Bei Überschneidung verdeckt ein Balken den anderen halb.

### R2 Plan wächst mit

Über das Ende hinaus kommt sofort eine Woche dazu, vor den Anfang ebenso, unter die letzte Zeile eine neue Zeile. Was neu ist, ist getönt und verschwindet beim Zurückziehen. Bei Überschneidung bekommt die Zeile eine zweite Bahn.

- **Für:**
  - Am flüssigsten.
  - Passt zum Zeitstrahl, der in Runde 6 nach beiden Seiten wächst.
- **Wider:**
  - Der Plan kann versehentlich wachsen.
  - Eine Zeile mit zweiter Bahn ist höher als die anderen.

### R3 Angebot am Rand

Der Balken stoppt wie in R1. Am Rand erscheint dabei eine gestrichelte Fläche:

- rechts: „1 Woche anhängen“;
- links über der Kopfspalte: „Davor“;
- unten: „Neue Zeile: hier ablegen“.

Nur wer auf der Fläche loslässt, vergrößert den Plan. Bei Überschneidung gibt es eine zweite Bahn wie in R2.

- **Für:**
  - Kein versehentliches Wachsen und trotzdem kein Umweg.
  - Die Fläche erklärt sich selbst.
  - Dasselbe Muster gilt für Meilensteine und Ereignisse.
- **Wider:**
  - Während des Ziehens gibt es ein Ziel mehr auf dem Bildschirm.
  - Eine Zeile mit zweiter Bahn ist höher.

---

## Empfehlung (entschieden)

- **Zeitstrahl: D3 Lupe.**
  - Dazu aus D2 die Liste beim Überfahren (D-g) in der Übersicht.
  - Dazu für alle die Zoomtreppe und die Länge nach Inhalt.
  - Reicht eine 8-fache Lupe nicht, rücken die Karten wie in D1 zur Seite (Fächer in der Lupe).
- **Projektplan: R3 Angebot am Rand.**
  - Bei Überschneidung bekommt die Zeile eine zweite Bahn.
  - Heraus nur über „⋯ → Als Form herauslösen“.
  - Dieselbe Regel gilt für Meilensteine sowie für Ereignisse und Epochen am Ende der Zeitstrahl-Linie.

Alle Maße sind in Leinwand-Einheiten (bei 100 % = px). „Bildschirm“ heißt: Die Größe bleibt bei jedem Zoom gleich.

### Zeitstrahl: dichte Stellen (D3)

| Teil | Wert |
|---|---|
| Dichte Stelle | mindestens 4 Ereignisse in Folge, je Nachbarabstand unter 36 bei gleichmäßigem Maßstab |
| Lupe: Abschnitt | Jahreslinie: auf ganze Jahre gerundet; Monatslinie: auf ganze Wochen (Montag bis Montag) |
| Lupe: Faktor k | so groß, dass die Karten in je eine Reihe oben und unten passen: k = ⌈ (Σ Kartenbreite + 12) / 2 / Abschnittsbreite ⌉, mindestens 2, höchstens 8. Beispiele: 1989–1990 → 6, 25. Sept.–23. Okt. 1989 → 6, 30. Okt.–20. Nov. 1989 → 8 |
| Lupe: Fläche | Grau hell #e0e0dd mit 42 % über die ganze Frame-Höhe; Name unten „Lupe · 6-fach gedehnt“, Arial 12 fett #5c5f63 (ab 35 % Zoom oben, Bildschirm 11); in der Übersicht als Schild „Lupe 6×“ in der Jahreszeile |
| Lupe: Grenzen | an Anfang und Ende eine senkrechte Linie 1, gestrichelt 4/4, Grau kräftig #6f6f6d mit 70 %, von y 22 bis zum unteren Rand. Um Linie bzw. Epoche bleibt eine Lücke (halbe Bandhöhe + 8): nichts liegt auf dem Band. Oben bei y 14 das Bruchzeichen „//“ (zwei Schrägstriche 1,5, #191b1d, 12 hoch, weißer Grund 16 × 16) |
| Lupe: Achse | Feinheit je Abschnitt nach Bildschirm-px: Jahr < 14 px → 10 Jahre; < 60 → 5 Jahre; < 300 → Jahre; Monat < 60 → Quartale; < 400 → Monate; Woche < 300 → Wochen; sonst Tage. Monats- und Jahresanfänge fett |
| Kartenreihen | genau eine über, eine unter der Linie. Oben zuerst; große Ereignisse und Bildkarten immer oben. In der Reihe so nah am Punkt wie möglich, Reihenfolge wie auf der Linie, Abstand 12 |
| Kompakte Karte | in dichten Stellen statt Karte: 140 × 64, Radius 8, Schatten und Kante wie Karte. Symbol 14 kräftig bei (10, 9), Datum Arial 12 #5c5f63, Titel Arial 13 fett, bis 2 Zeilen, Innenabstand 10 |
| Abstände | Karte oben endet 64 über der Linie (Runde 6: 52). Unten: Jahre +36, Klammer 1 +60, Klammer 2 +82, Karten ab +108 (ohne Klammern ab +60). Oberer Rand 56 (Legende) |
| Stiel | 1,5 kräftig; 8 senkrecht aus der Karte, dann schräg bis 6 vor die Epoche bzw. Linie |
| Anker (A1) | gefüllter Punkt r 4,5 (große Ereignisse und Bildkarten r 6, Etiketten-Stufe r 3,5 Bildschirm) im kräftigen Ton der Kategorie, weißer Rand 1,5. Mitte auf der Kante zur Kartenseite: auf einer Epoche 14 von der Linienmitte, sonst 3. Gewählt: Punkt in Hauptfarbe #00679e plus Ring 2 im Abstand 5 |
| Stielende | an der Mitte des Ankers, nicht in der Linienmitte |
| Gruppe (D2) | statt weißer Klammer auf der Linie: Klammer 4 hoch an der oberen Kante, #191b1d (offen: Hauptfarbe), weißer Rand 1; Mitglieder als Striche 2 × 6 in Kategoriefarbe darüber |
| Eng liegende Anker | unter 12 Bildschirm-px Abstand: Strich 3 × 8 an der Kante, nach außen, in Kategoriefarbe, weißer Rand 1 |
| Linie endet | zu Beginn der Einheit nach dem letzten Ereignis (+ 7 Tage). Dahinter „später“ gestrichelt 5/4, 30 lang |

### Zeitstrahl: Zoomtreppe (alle Varianten)

| Zoom | Was man sieht |
|---|---|
| ab 60 % | Karten wie oben |
| 35–60 % | Etiketten in Bildschirmgröße: Titel Arial 12 fett (bis 150 px, sonst „…“), Datum Arial 11 #5c5f63, weißer Grund. Bild als Vorschau 26 hoch. Punkte r 5, Ring 2. Reihen wie Karten, Abstand 10. Jahre Bildschirm 11 |
| unter 35 % | Übersicht. Dichtestreifen über der Linie: je Jahr (in der Lupe je Quartal) ein Stapel aus Kästchen 2–5 Bildschirm-px hoch, 1 Lücke, Reihenfolge Politik, Gesellschaft, Technik, Kultur. Darüber in einer Reihe: Namen großer Ereignisse („Mauerfall · 1989“, Bildschirm 12 fett) und je dichter Stelle ein Schild „1989–1990 · 11 Ereignisse“ (24 hoch, #191b1d, weiß 12 fett). Linie mindestens 3, Epoche mindestens 16 Bildschirm-px hoch |
| Überfahren eines Schildes oder Lupen-Streifens | Liste (300 breit, Zeile 30, Radius 12): Farbpunkt r 5, Titel 13, Datum 12 rechts. Klick → Zoom 100 % auf das Ereignis, gewählt, Knopf „Zurück zur Übersicht“; Esc stellt Zoom und Ausschnitt wieder her |

### Projektplan: Rand (R3)

| Teil | Wert |
|---|---|
| Ziehen | ändert nur Start/Ende und Zeile. Balken bleibt zwischen Planbeginn und Planende und in einer vorhandenen Zeile |
| Anschlag | Balken stoppt; Zeiger darf weiter. Plakette: „Planende · 8.–26. März“, „Planbeginn · 4.–15. Jan.“, „Letzte Zeile · Launch“ |
| Fläche rechts | erscheint, sobald der Balken das Ende berührt: 64 breit, 12 neben dem Frame, ganze Höhe der Zeilen; Hauptfarbe 6 % (darüber 16 %), gestrichelt 6/4, 1,5 (darüber 2) Bildschirm-px; „+“-Kreis 24 und „1 Woche anhängen“ quer, Arial 13 fett Hauptfarbe |
| Fläche links | über der Kopfspalte (Zeilenbereich), Pille „Davor“ |
| Fläche unten | 72 hoch unter der letzten Zeile, ganze Breite, Pille „Neue Zeile: hier ablegen“ (28 hoch, Bildschirm) |
| Loslassen auf Fläche | Plan wächst um so viele Einheiten, wie der Balken braucht (mindestens 1, F20). Neue Zeile heißt „Neue Zeile“, nächste Palettenfarbe, Name gleich im Eingabefeld. Hinweis mit „Rückgängig“ (44 hoch) |
| Loslassen daneben | wie R1: Balken bleibt am Rand |
| Überschneidung | Zeile bekommt eine zweite Bahn: 136 statt 80 hoch, Balken bei +16 und +72. Plakette „Launch · 2. Bahn · 8.–19. März“. Wird die Bahn frei, wieder 80 |
| Plakette | wie Runde 6 (#191b1d, Arial 13 fett weiß, 28 hoch). Warnung nur in R1: Koralle kräftig #c43e45, weiß 5,09 : 1, Symbol „warning“ 18 |
| Als Form herauslösen | im Menü „⋯“ des Balkens, 52 hoch mit Unterzeile „Daten bleiben als Text“. Form: Rechteck mit Radius in der Zeilenfarbe, Text „Name · Start–Ende Jahr“. Abhängigkeit → Verbinder |
| Meilenstein | gleiche Regeln. „Über alle Zeilen“: Name als Fähnchen oben in der Achse (y 5, 20 hoch, Radius 10, #191b1d, Arial 12 fett weiß), rechtsbündig am Frame, sonst über der Linie zentriert |
| Ereignis / Epoche | ziehen nur entlang der Linie. Am Ende Anschlag „Linienende · 31. Dez. 1989“, daneben Fläche „Linie verlängern“ (1 Einheit) |

### Neue Felder: gespeichert oder nur Ansicht

| Feld | Art | Bemerkung |
|---|---|---|
| Maßstab „Mit Lupe“ | gespeichert (für alle), am Zeitstrahl | Chip in der Kontextleiste: Gleichmäßig · Mit Lupe · Logarithmisch. Neu angelegte Zeitstrahlen: „Mit Lupe“ (F15) |
| Lupen-Abschnitte und Faktor | berechnet, nicht gespeichert | neu berechnet beim Loslassen, nicht während des Ziehens (F16) |
| Linienende | berechnet; gespeichert nur, wenn jemand das Ende zieht | vorhandenes Feld „bis“ |
| Zweite Bahn | berechnet aus Überschneidung | Balken speichert weiter nur seine Zeile |
| Gruppe aufgeklappt (D2) | nur Ansicht, nicht gespeichert | entfällt mit D3 |
| Planlänge, Planbeginn | gespeichert, vorhandene Felder | |

### Was sich gegenüber Runde 6 ändert

| Runde 6 | Neu | Warum |
|---|---|---|
| Karten weichen in Etagen aus | eine Reihe je Seite, Lupe und Fächer | Türme, Stiele durch Karten |
| Ereignis-Anker: weißer Kreis r 7 / 9, Ring 3, mittig auf der Linie | gefüllter Punkt r 4,5 / 6 auf der Kante zur Karte | Kreis verdeckte die Epoche |
| Stiel knickt 18 vor der Linie waagrecht | schräg, 8 senkrecht aus der Karte | waagrechte Knicke lagen übereinander |
| Karte oben 52 über der Linie; Jahre bei +78, Karten unten ab +100 | 64; Jahre +36, Klammern +60/+82, Karten +108 | Platz für schräge Stiele; Jahreszahlen nicht mehr zwischen Stielen |
| unter 40 %: Punkte und Zahlenkreise | Zoomtreppe 60 / 35 % mit Etiketten und Übersicht | leere Kästen, angeschnittene Zahlen |
| alle Zeilen gleich hoch | Ausnahme: zweite Bahn bei Überschneidung | nichts darf verdeckt liegen |
| Meilenstein-Name rechts oder links der Raute | bei „über alle Zeilen“ als Fähnchen in der Achse | „…“ am rechten Rand (Bild 20) |

## Fragen F15–F21 (entschieden am 07.12.2026: wie empfohlen)

- **F15 Lupe als Standard?** Empfehlung: ja, „Mit Lupe“ für neue Zeitstrahlen. Bestehende bleiben „Gleichmäßig“, bis jemand umstellt, damit sich kein vorhandenes Bild von selbst ändert.
- **F16 Wann rechnet die Lupe neu?** Empfehlung: nach dem Anlegen, Löschen oder Loslassen eines Ereignisses, nie während des Ziehens. Sonst wackelt die Linie unter dem Zeiger.
- **F17 Form zurück in den Plan?** Empfehlung: später. „Als Balken übernehmen“ nur anbieten, wenn der Text der Form ein Datum enthält.
- **F18 Lassen sich Ereignisse und Epochen heute aus dem Zeitstrahl ziehen?** Die Bilder zeigen es nicht. Bitte im Code prüfen. Empfehlung: dieselbe Regel wie beim Balken (Anschlag plus Fläche „Linie verlängern“).
- **F19 Zweite Bahn als Ausnahme zu „alle Zeilen gleich hoch“?** Empfehlung: ja. Die Alternative ist die Warnung aus R1, bei der ein Balken halb verdeckt bleibt.
- **F20 Um wie viel wächst der Plan auf der Fläche?** Empfehlung: so viel, wie der Balken braucht, mindestens 1 Einheit. Die Plakette nennt die Zahl („Plan +2 Wochen“).
- **F21 Liste beim Überfahren: Verzögerung?** Empfehlung: 300 ms mit der Maus, ein Tipp mit Stift und Finger. Die Liste schließt, wenn der Zeiger sie 300 ms verlassen hat.

## Bild

„Berlin, Checkpoint Charlie, Nacht des Mauerfalls“, Bundesarchiv, Bild 183-1989-1110-018, Foto Klaus Oberst, CC BY-SA 3.0 DE, über Wikimedia Commons. Die Datei liegt in `basis/bilder/`. Die Quelle muss in der Umsetzung sichtbar bleiben.
