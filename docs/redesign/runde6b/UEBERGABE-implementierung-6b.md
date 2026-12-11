# Übergabe zur Umsetzung: Runde 6b (Zeitstrahl dicht, Rand des Projektplans)

Stand 07.12.2026. Für alle, die Runde 6b in Knorke bauen, als Person oder als Coding-Instanz.

Entschieden am 07.12.2026:
- Zeitstrahl **D3 Lupe**, mit Anker **A1** auf der Kante;
- Projektplan **R3 Angebot am Rand**, mit zweiter Bahn bei Überschneidung;
- **F15–F21** wie empfohlen.

Diese Datei sagt, **in welcher Reihenfolge** gebaut wird und **wann ein Schritt fertig ist**. *Was* gebaut wird, steht verbindlich in `runde6b.md`.

---

## 1. Lesereihenfolge

1. **`runde6b.md`**, Abschnitt „Empfehlung (entschieden)“: alle Wertetabellen. Sie sind die Vorgabe.
2. **`runde6b.html`**, `#E`, danach `#D3` und `#R3`: wie es aussieht, mit Bildfolgen für jeden Ablauf. Die Seite läuft ohne Internet.
3. **`UEBERGABE-6b.md`** §4: die Beispieldaten „Deutsche Geschichte seit 1945“, „Herbst 1989“ und „Website-Relaunch“. Damit wird jeder Schritt geprüft.
4. **`basis/runde6.md`**: alles, was Runde 6b nicht anfasst, also Farben, Karten, Achse, Bedienung und Plakette, gilt weiter. Wo sich beide widersprechen, gilt Runde 6b. Die Tabelle „Was sich gegenüber Runde 6 ändert“ in `runde6b.md` zählt alle Stellen auf.
5. **`screenshots/heute/`**: der Stand vor der Umsetzung, Bilder 10–17 und 20–25. Jeder Schritt unten nennt, welches Bild danach nicht mehr so aussehen darf.

## 2. Was fest ist und was frei

| Fest (nicht ohne Rückfrage ändern) | Frei (nach eigenem Ermessen) |
|---|---|
| alle Maße, Farben, Schwellen und Texte aus den Tabellen in `runde6b.md` | Aufbau im Code, Namen von Funktionen und Klassen |
| Ziehen löst nie einen Balken, Meilenstein, ein Ereignis oder eine Epoche aus dem Objekt | wie die Fläche am Rand technisch erkannt wird (Hit-Test, Zonen) |
| Auf Epoche und Linie liegt nichts außer Text der Epoche selbst: keine Anker, keine Lupen-Grenzen, keine Klammern | Rechenweg der Platzierung, solange das Ergebnis gleich ist (siehe §6) |
| Neue Zeitstrahlen „Mit Lupe“, bestehende „Gleichmäßig“ (F15) | Animationen, solange sie unter 200 ms bleiben und abschaltbar sind (`prefers-reduced-motion`) |
| Nur Konva-Mittel: Rechtecke mit Radius, Pfade, Kreise, Linien, Text, Deckkraft, Schatten, Clip, Bilder. Keine Verläufe, keine Filter | Reihenfolge innerhalb eines Schritts |
| Quelle des Mauerfall-Fotos (Bundesarchiv, CC BY-SA 3.0 DE) bleibt sichtbar | |

## 3. Datenmodell: was neu ist

Vorhandene Felder haben Vorrang. Heißt etwas im Code schon anders, wird es weiterverwendet und als F22 ff. notiert (siehe §7).

| Objekt | Feld | Art | Wert / Regel |
|---|---|---|---|
| Zeitstrahl | `scale` | gespeichert | `"even"` \| `"lens"` \| `"log"`. Neu angelegt: `"lens"`. Beim Laden ohne Feld: `"even"` (F15) |
| Zeitstrahl | Lupen-Abschnitte `{a, b, k}` | berechnet, **nicht** gespeichert | neu nach Anlegen, Löschen oder Loslassen eines Ereignisses, nie während des Ziehens (F16) |
| Zeitstrahl | Linienende | berechnet | Beginn der Einheit nach dem letzten Ereignis + 7 Tage. Gespeichert nur, wenn jemand das Ende zieht (vorhandenes Feld „bis“) |
| Projektplan | `start`, Länge `n` | gespeichert, vorhanden | ändern sich nur durch Loslassen auf einer Fläche am Rand oder über die Einstellungen |
| Zeile | zweite Bahn | berechnet | aus Überschneidungen. Ein Balken speichert weiter nur seine Zeile. Die Bahn wird beim Zeichnen bestimmt |
| Balken → Form | — | Umwandlung | „Als Form herauslösen“ erzeugt eine Rechteck-Form mit Radius in der Zeilenfarbe und dem Text „Name · Start–Ende Jahr“. Die Abhängigkeit wird ein Verbinder. Nichts geht verloren |

**Migration:** Bestehende Pläne und Zeitstrahlen sehen nach dem Laden gleich aus. Neu sind nur die Anker (A1), die Stiele, die Abstände (Schritt 5) und das Linienende (Schritt 8). Es werden keine Daten umgeschrieben.

## 4. Schritte

Jeder Schritt ist ein eigener PR. Ein Schritt ist fertig, wenn **alle** Punkte unter „Fertig, wenn“ zutreffen **und** die gemeinsamen Kriterien in §5 erfüllt sind. Die Schritte 1–4 (Projektplan) und 5–11 (Zeitstrahl) sind unabhängig voneinander und können parallel laufen.

### Schritt 0: Prüfen, bevor gebaut wird (½ Tag)

- **F18 im Code klären:** Lassen sich Ereignisse oder Epochen heute aus dem Zeitstrahl ziehen? Ergebnis als Kommentar in den PR von Schritt 8.
- §3 mit dem echten Datenmodell abgleichen. Abweichungen als F22 ff. notieren.
- Die drei Beispiele aus `UEBERGABE-6b.md` §4 als Testboards anlegen.

**Fertig, wenn:** F18 beantwortet ist, die Abweichungen notiert sind und die drei Testboards bestehen.

### Schritt 1: Projektplan – nichts fällt mehr heraus (dringend, klein)

Bugfix gegen die Bilder 22–25.

- Ziehen ändert nur Start, Ende und Zeile. Der Balken bleibt zwischen Planbeginn und Planende und in einer vorhandenen Zeile. Der Zeiger darf weiter.
- Plakette am Rand:
  - „Planende · 8.–26. März“;
  - „Planbeginn · 4.–15. Jan.“;
  - „Letzte Zeile · Launch“.
- Gleiches gilt für Meilensteine.

**Fertig, wenn:**
- „Nutzertests“ unter die letzte Zeile gezogen und losgelassen ein Balken in „Launch“ bleibt, mit Daten, Fortschritt und Abhängigkeit (nicht mehr Bild 24).
- „Schulung Redaktion“ weit nach rechts gezogen am 26. März endet und ein Balken bleibt (nicht mehr Bild 25).
- „Anforderungen“ nach links gezogen am 4. Jan. beginnt.
- „Go-live“ nach rechts gezogen am 26. März stehen bleibt.
- die Plakette in jedem Fall den Text oben zeigt, nie Daten außerhalb des Plans (nicht mehr Bild 22).
- Rückgängig jeden Zug in einem Schritt zurücknimmt.

### Schritt 2: Projektplan – Flächen am Rand (R3)

- Sobald der Balken das Ende berührt, erscheint die Fläche rechts: 64 breit, 12 neben dem Frame, Text „1 Woche anhängen“.
- Links erscheint über der Kopfspalte die Fläche „Davor“.
- Unten erscheint eine Fläche, 72 hoch, mit „Neue Zeile: hier ablegen“.
- Über einer Fläche: Hauptfarbe mit 16 % statt 6 %, Rand 2 statt 1,5. Die Plakette nennt die Folge („Loslassen: Plan +1 Woche“).
- Loslassen auf der Fläche:
  - Der Plan wächst so viel, wie der Balken braucht, mindestens um 1 Einheit (F20).
  - Eine neue Zeile heißt „Neue Zeile“, bekommt die nächste Palettenfarbe und ihr Name ist gleich im Eingabefeld.
  - Ein Hinweis „Plan bis 2. Apr. verlängert · Rückgängig“ bleibt 8 s stehen.
- Loslassen daneben verhält sich wie Schritt 1.
- Gleiches für Meilensteine.

**Fertig, wenn:**
- die Bildfolgen `#R3` „Nach rechts“, „Nach links“ und „Nach unten“ Schritt für Schritt so nachgestellt werden können.
- Loslassen 1 px neben der Fläche nichts vergrößert.
- ein 3-Wochen-Balken, auf der rechten Fläche losgelassen, den Plan um genau so viele Wochen verlängert, wie er braucht. Die Plakette nennt die Zahl.
- „Davor“ den Planbeginn um 1 Woche früher setzt und alle anderen Balken ihre Daten behalten.
- die Flächen im Export (PNG/SVG/PDF) nie erscheinen.
- die Flächen mit dem Stift genauso gehen. Die Trefferfläche ist mindestens 44 Bildschirm-px groß.

### Schritt 3: Projektplan – zweite Bahn bei Überschneidung

- Überlappen sich zwei Balken einer Zeile, wird die Zeile 136 statt 80 hoch. Die Balken liegen bei +16 und +72.
- Die Vorschau erscheint schon während des Ziehens. Die Plakette lautet „Launch · 2. Bahn · 8.–19. März“.
- Wird die Bahn frei, ist die Zeile wieder 80 hoch.
- Abhängigkeiten zeichnen sich zur neuen Lage.

**Fertig, wenn:**
- „Nutzertests“ auf „Schulung Redaktion“ beide Balken vollständig sichtbar zeigt (nicht mehr Bild 22).
- nach Zurückziehen in „Test“ die Zeile „Launch“ wieder 80 hoch ist.
- drei überlappende Balken drei Bahnen ergeben (192 hoch). Die Regel lautet: Bahnen = größte Zahl gleichzeitiger Balken.
- nichts davon gespeichert wird außer der Zeile des Balkens (§3).

### Schritt 4: Projektplan – bewusst heraus und Meilenstein-Fähnchen

- Menü „⋯“ des Balkens: Eintrag „Als Form herauslösen“, 52 hoch, mit Unterzeile „Daten bleiben als Text“.
- Ergebnis: eine Form mit dem Text „Name · Start–Ende Jahr“; die Abhängigkeit wird ein Verbinder; ein Hinweis mit „Rückgängig“ erscheint.
- Ein Meilenstein „über alle Zeilen“ zeigt seinen Namen als Fähnchen oben in der Achse:
  - y 5, 20 hoch, Radius 10, #191b1d, Arial 12 fett weiß;
  - am Frame rechtsbündig, sonst über der Linie zentriert;
  - neben der Raute steht dann nichts.
- F17 („Als Balken übernehmen“) kommt **nicht** in diesen Schritt.

**Fertig, wenn:**
- „Go-live · 25. März“ vollständig lesbar ist (nicht mehr „…“ in Bild 20).
- Herauslösen und Rückgängig den Balken mit allen Feldern wiederherstellen, auch Fortschritt und Abhängigkeit.
- das Menü per Tastatur erreichbar ist (Tab, Enter) und Esc es schließt.

### Schritt 5: Zeitstrahl – Grundgeometrie (A1, Stiele, Abstände)

- Anker A1:
  - gefüllter Punkt r 4,5 (groß und Bild: r 6) in Kategoriefarbe, weißer Rand 1,5;
  - die Mitte liegt auf der Kante zur Kartenseite: auf einer Epoche 14 von der Linienmitte, sonst 3;
  - gewählt: Hauptfarbe #00679e plus Ring 2 im Abstand 5.
- Stiel: 1,5 stark; 8 senkrecht aus der Karte, dann schräg bis 6 vor die Kante, Ende am Anker.
- Abstände:
  - Karte oben endet 64 über der Linie;
  - unten: Jahre bei +36, Klammer 1 bei +60, Klammer 2 bei +82, Karten ab +108 (ohne Klammern ab +60);
  - oberer Rand 56.
- Jahreszahlen, Epochen- und Klammernamen stehen auf weißem Grund (3 Innenabstand) über den Stielen.
- Eng liegende Anker (unter 12 Bildschirm-px): Strich 3 × 8 an der Kante, nach außen.

**Fertig, wenn:**
- auf „Bonner Republik“ und „Egon Krenz Generalsekretär“ kein Anker, Stiel oder Strich im Band liegt. Prüfen bei 100 % mit `#E` „Anker der Ereignisse“, A1.
- kein Stiel einen Text kreuzt (Jahre, Epochennamen).
- die lockeren 1960er bei 100 % wie Bild 15 aussehen, nur mit den neuen Ankern.

### Schritt 6: Zeitstrahl – eine Reihe je Seite, Fächer, kompakte Karten

- Genau eine Kartenreihe über und eine unter der Linie. Oben zuerst; große Ereignisse und Bildkarten immer oben.
- In der Reihe so nah am Punkt wie möglich, Reihenfolge wie auf der Linie, Abstand 12. Rechenweg siehe §6 (`fan`, `pav`).
- Dichte Stelle: mindestens 4 Ereignisse in Folge, je unter 36 Abstand bei gleichmäßigem Maßstab. Dort gibt es kompakte Karten mit 140 × 64.
- Reicht der Platz nicht, wird der Frame breiter, nie höher.

**Fertig, wenn:**
- „Deutsche Geschichte“ im Maßstab „Gleichmäßig“ **495** hoch ist (heute 1430, Bild 13b).
- „Herbst 1989“ im Maßstab „Gleichmäßig“ **408** hoch ist (heute 1430, Bild 16).
- sich keine zwei Karten überlappen und kein Stiel eine Karte kreuzt, auch nicht bei 1989/90 und im November 1989 (nicht mehr Bilder 13, 14, 17).
- ein neues Ereignis am 7. Nov. 1989 nur die Nachbarn seitlich verschiebt; keine Karte wechselt die Seite der Linie (Bildfolge `#D1`, „neues Ereignis“).

### Schritt 7: Zeitstrahl – Lupe (D3)

- Erkennung wie in Schritt 6.
- Abschnitt: auf Jahre (Jahreslinie) bzw. Wochen von Montag bis Montag (Monatslinie) gerundet.
- k = ⌈ (Σ Kartenbreite + 12) / 2 / Abschnittsbreite ⌉, 2 bis 8.
- Fläche:
  - #e0e0dd mit 42 % über die ganze Frame-Höhe;
  - Name „Lupe · 6-fach gedehnt“: unten, ab 35 % Zoom oben.
- Grenzen:
  - gestrichelt 4/4, 1 breit, #6f6f6d mit 70 %;
  - **Lücke um Linie und Epoche** (halbe Bandhöhe + 8);
  - „//“ oben bei y 14.
- Achse je Abschnitt in passender Feinheit (Tabelle „Lupe: Achse“).
- Reicht k = 8 nicht, rücken die Karten wie in Schritt 6 zur Seite.
- Chip „Maßstab“ in der Kontextleiste: Gleichmäßig · Mit Lupe · Logarithmisch.
- Neu berechnen nur nach Anlegen, Löschen oder Loslassen (F16).

**Fertig, wenn:**
- „Deutsche Geschichte“ mit Lupe genau eine Lupe 1989–1990 mit k = 6 hat. Der Frame ist 7082 × **495**, die Stiele haben höchstens 110 Versatz.
- „Herbst 1989“ zwei Lupen hat (25. Sept.–23. Okt. k = 6, 30. Okt.–20. Nov. k = 8). Der Frame ist **360** hoch.
- keine Lupen-Grenze auf einer Epoche liegt (nicht wie im Bild vom 07.12.2026 mit „Egon Krenz“).
- während des Ziehens eines Ereignisses die Linie nicht wackelt.
- bestehende Zeitstrahlen nach dem Laden „Gleichmäßig“ sind, neue „Mit Lupe“.

### Schritt 8: Zeitstrahl – Länge nach Inhalt und Rand

- Die Linie endet zu Beginn der Einheit nach dem letzten Ereignis (+ 7 Tage). Dahinter steht „später“, gestrichelt 5/4 und 30 lang.
- Ereignisse und Epochen lassen sich nur entlang der Linie ziehen. Am Ende stoppen sie: „Linienende · 31. Dez. 1989“.
- Daneben erscheint die Fläche „Linie verlängern“ (1 Einheit), wie in Schritt 2. Die Antwort aus F18 entscheidet, ob vorher etwas abgeschaltet werden muss.

**Fertig, wenn:**
- „Herbst 1989“ am 1. Jan. 1990 endet (heute Sept. 1990, Bild 16).
- „Brandenburger Tor“ nach rechts gezogen am 31. Dez. 1989 stoppt und erst auf der Fläche die Linie verlängert.
- kein Ereignis und keine Epoche durch Ziehen das Objekt verlassen.

### Schritt 9: Zeitstrahl – Zoomtreppe

- **Ab 60 %:** Karten.
- **35–60 %:** Etiketten in Bildschirmgröße:
  - Titel 12 fett (bis 150 px, sonst „…“), Datum 11, weißer Grund;
  - Bild als Vorschau, 26 hoch;
  - Reihen wie Karten, Abstand 10.
- **Unter 35 %:** Übersicht:
  - Dichtestreifen je Jahr (in der Lupe je Quartal);
  - Namen großer Ereignisse;
  - je dichter Stelle ein Schild „1989–1990 · 11 Ereignisse“;
  - Linie mindestens 3, Epoche mindestens 16 Bildschirm-px.

**Fertig, wenn:**
- bei 45 % kein leerer Kasten zu sehen ist (nicht mehr Bild 12).
- bei 30 % keine Zahlenkreise und nichts Angeschnittenes zu sehen sind (nicht mehr Bild 11).
- „Deutsche Geschichte“ eingepasst Dichtestreifen, Epochen und „Mauerfall · 1989“ zeigt (nicht mehr Bild 10).
- alle Etiketten bei 45 % im Frame liegen und sich nicht überdecken.

### Schritt 10: Zeitstrahl – Liste beim Überfahren und Sprung

- Überfahren eines Schildes oder Lupen-Streifens (300 ms; Stift und Finger: ein Tipp) öffnet eine Liste:
  - 300 breit, Zeile 30;
  - je Zeile Farbpunkt, Titel und Datum.
- Klick auf einen Eintrag:
  - Zoom 100 % auf das Ereignis, das dann gewählt ist;
  - Knopf „Zurück zur Übersicht“;
  - Esc stellt Zoom und Ausschnitt wieder her.
- Die Liste schließt 300 ms, nachdem der Zeiger sie verlassen hat (F21).

**Fertig, wenn:**
- die Bildfolge `#D3` „dichte Stelle sehen → hineinsehen → wählen → wieder zu“ nachgestellt werden kann.
- die Liste per Tastatur bedienbar ist: Pfeile, Enter, Esc.

### Schritt 11: Telefon (senkrecht, unter 600 px)

- In einer dichten Stelle werden aus Karten Zeilen, 48 hoch, mit Titel 15 fett und Datum 13.
- In der Lupe stehen links Monate statt Jahre, dazu ein grauer Streifen „Lupe · Monate“.
- Bildkarten bleiben Bildkarten.

**Fertig, wenn:** 1989–1990 auf 390 × 844 ohne waagrechtes Scrollen so aussieht wie in `#D3` unter „Telefon“ (kompakte Zeilen 48 hoch statt voller Karten) und die Quelle des Mauerfall-Fotos auf dem Blatt erscheint.

## 5. Gemeinsame Kriterien (für jeden PR)

- **Werte:** Maße, Farben und Texte stimmen mit `runde6b.md` überein. Abweichungen nur mit Notiz als F22 ff.
- **Export:**
  - PNG, SVG und PDF zeichnen wie die Leinwand bei 100 %.
  - Flächen am Rand, Plaketten, „+“, Listen und „später“ erscheinen nie.
- **Zoom:** Linien der Achse und Lupen-Grenzen bleiben 1 Bildschirm-px. Plaketten, Flächen und Listen haben Bildschirmgröße.
- **Bedienung:**
  - Maus, Stift (Trefferflächen mindestens 44) und Tastatur gehen alle.
  - Kein Schritt braucht Rechtsklick oder langes Drücken.
- **Kontrast:** Text mindestens 4,5 : 1. Farbe trägt nie allein eine Bedeutung; die Plakette sagt es auch in Worten.
- **Rückgängig:** Jede Aktion ist mit einem Schritt rückgängig zu machen.
- **Mehrere Personen:** Was eine Person zieht, sehen andere erst nach dem Loslassen. Berechnete Dinge (Lupe, zweite Bahn) rechnet jedes Gerät selbst.
- **Sprache:** Deutsch und Englisch, Texte aus §8.
- **Testboards:** Die drei Beispiele aus §4 der Übergabe sehen nach dem PR aus wie in `runde6b.html`. Wenn möglich, gibt es dazu ein Bildvergleichstest.

## 6. Hilfe aus der Entwurfsdatei

Der Code in `src6b/` ist ein **Entwurf auf Canvas 2D**, kein Produktivcode. Die Rechenwege lassen sich aber direkt übernehmen:

| Was | Wo | Hinweis |
|---|---|---|
| geordnete Reihe ohne Überlappung | `pav()` in `src6b/dicht6b.js` | isotone Regression („pool adjacent violators“), O(n) |
| Seite oben/unten und Fächer | `fan()` | große Ereignisse, Bildkarten und Gruppen immer oben |
| Grundlayout, Höhe, Breite | `layCard()` | liefert auch die Frame-Maße aus §4 |
| dichte Stellen, Lupe | `clustersOf()`, `lensFor()`, `mkScale()` in `src6b/daten6b.js` | Maßstab als stückweise lineare Funktion |
| Achse je Abschnitt | `ticksOf()`, `tickLevel()` | Beschriftungen weichen einander aus, fette zuerst |
| Anker, Kante | `edgeAt()`, `dotsD()` | Modus `edge` = A1 |
| Lupen-Grenzen | `lensJoints()` | Lücke um das Band |
| Dichtestreifen | `histo()` | |
| zweite Bahn | `planLayout`-Hülle oben in `src6b/rand6b.js` | im Entwurf nur zwei Bahnen; in der Umsetzung n Bahnen (Schritt 3) |
| Meilenstein-Fähnchen | `drawMs`-Hülle in `src6b/rand6b.js` | |

Bauen der Entwurfsseite: `node src6b/build6b.mjs`, prüfen: `node src6b/check6b.mjs`.

## 7. Wenn etwas nicht passt

- Neue Fragen laufen weiter als **F22, F23, …**: in dieser Datei unter §9, je mit Empfehlung, dazu ein Verweis im PR.
- Kein Schritt wartet auf eine Antwort: Es gilt die eigene Empfehlung, bis jemand anders entscheidet.
- Commits: `zeit-6b: Schritt N – kurzer Satz`. Ein PR je Schritt, Titel `Runde 6b · Schritt N: …`. Im PR stehen die „Fertig, wenn“-Punkte als Checkliste.

## 8. Texte (DE / EN)

| Schlüssel | Deutsch | Englisch |
|---|---|---|
| plan.edge.end | Planende · {Zeitraum} | End of plan · {range} |
| plan.edge.start | Planbeginn · {Zeitraum} | Start of plan · {range} |
| plan.edge.lastRow | Letzte Zeile · {Zeile} | Last row · {row} |
| plan.zone.addWeek | 1 Woche anhängen | Add 1 week |
| plan.zone.addUnit | {n} {Einheit} anhängen | Add {n} {unit} |
| plan.zone.before | Davor | Before |
| plan.zone.newRow | Neue Zeile: hier ablegen | New row: drop here |
| plan.zone.release.grow | Loslassen: Plan +{n} {Einheit} | Release: plan +{n} {unit} |
| plan.zone.release.start | Loslassen: Plan beginnt {Datum} | Release: plan starts {date} |
| plan.zone.release.row | Loslassen: neue Zeile · {Zeitraum} | Release: new row · {range} |
| plan.toast.grown | Plan bis {Datum} verlängert | Plan extended to {date} |
| plan.toast.earlier | Plan beginnt am {Datum} | Plan now starts on {date} |
| plan.row.new | Neue Zeile | New row |
| plan.lane2 | {Zeile} · 2. Bahn · {Zeitraum} | {row} · lane 2 · {range} |
| plan.detach | Als Form herauslösen | Detach as shape |
| plan.detach.sub | Daten bleiben als Text | Dates stay as text |
| plan.toast.detached | „{Name}“ ist jetzt eine Form | “{name}” is now a shape |
| common.undo | Rückgängig | Undo |
| tl.edge.end | Linienende · {Datum} | End of line · {date} |
| tl.zone.extend | Linie verlängern | Extend line |
| tl.later | später | later |
| tl.scale | Maßstab | Scale |
| tl.scale.even | Gleichmäßig | Even |
| tl.scale.lens | Mit Lupe | With magnifier |
| tl.scale.log | Logarithmisch | Logarithmic |
| tl.lens.name | Lupe · {k}-fach gedehnt | Magnifier · {k}× stretched |
| tl.lens.short | Lupe {k}× | Magnifier {k}× |
| tl.cluster | {Zeitraum} · {n} Ereignisse | {range} · {n} events |
| tl.back | Zurück zur Übersicht | Back to overview |
| tl.phone.lens | Lupe · Monate | Magnifier · months |

## 9. Neue Fragen (F22 ff.)

Eingetragen in Schritt 0/5 (Factory-Job 545, 07.12.2026).

**Antwort auf F18 (Ereignisse und Epochen aus dem Zeitstrahl ziehen).** Ja, auf zwei Wegen; belegt im Test
„job 545, F18 of design round 6b“ (`tests/js/board/chrono.test.mjs`):
- Ein **einzelnes** Ereignis oder eine einzelne Epoche bleibt drin: `BoardSession.chronoMove` liest nur das
  Datum am losgelassenen x, y bleibt (Seite bzw. Ebene); die Linie wächst bis zum neuen Datum.
- **Mehrere gewählte** Ereignisse/Epochen: `chronoMove` nimmt nur ein Element, also läuft das gewöhnliche
  Verschieben (`actions.moveItems`); unter dem Zeitstrahl losgelassen liegen sie danach als `chEvent` auf
  der Tafel, ohne Zeitstrahl.
- Ein einzelnes Element, dessen Datum die Linie nicht erreichen kann (über `CH_W_MAX` hinaus, `layoutOps`
  `error: 'long'`): ebenfalls das gewöhnliche Verschieben, es verlässt den Zeitstrahl mit unveränderten Daten.
- Stift und Maus gehen denselben Weg; ein Finger verschiebt dort nur die Tafel (Job 533).

Empfehlung für Schritt 8: `chronoMove` (und `chronoTransform`) gelten für jede Auswahl aus Kindern eines
Zeitstrahls; wo das Layout ablehnt, wird der Zug abgelehnt (Anschlag), nie an `moveItems` weitergereicht.

**F22 Maßstab „lens“ braucht den Server.** `data.ch.scale` kennt heute `even` und `log`; der Server prüft
die Liste (`lib/Service/Chrono.php` `SCALES`, Golden `tests/fixtures/chrono-golden.json`). Ein Client mit
`"lens"` würde abgewiesen. Empfehlung: Schritt 7 erweitert Client und Server gemeinsam; ältere Clients
zeichnen einen unbekannten Maßstab als `even`.

**F23 Es gibt kein Feld „bis“.** Das Linienende ist die Breite des Frames (`w`, abzüglich `CH_PAD` bei v 2);
der Kontextleisten-Eintrag „To“ setzt die Breite. Empfehlung: Schritt 8 bleibt dabei („gespeichert“ heißt:
die Breite), kein neues Feld.

**F24 Projektplan: keine Länge `n`.** `data.tl = {start, unit, v}`; die Länge ist die Breite des Frames
(Einheiten zu 80 rechts der Kopfspalte), die Zeilen sind `data.lanes`. Balken speichern keine Daten, ihre
Daten folgen aus x und w. Empfehlung: so lassen (Schritte 1–4 sind so gebaut).

**F25 Bestehende Zeitstrahlen und die neuen Abstände.** Beim Laden wird nichts geschrieben; Anker, Stiele und
Jahreszahlen zeichnen sofort neu, die Karten rücken erst bei der nächsten Änderung des Zeitstrahls auf 64/60/108.
Empfehlung: so lassen; ob beim Öffnen einmal neu gelegt werden soll, ist als Frage im Backlog.

**F26 Stielende.** Die Tabelle sagt „schräg bis 6 vor die Kante“, der Entwurf (`stemD`) endet immer
mindestens 20 von der Linienmitte. Umgesetzt: Kante + 6 (9 neben der Linie, 20 auf einer Epoche).

**F27 Höhe bei mittiger Linie (Schritt 6, Factory-Job 547).** Die Zielhöhen 495 („Deutsche Geschichte“) und 408
(„Herbst 1989“) setzen eine Linie außerhalb der Frame-Mitte voraus: oben die höchste Karte, unten nur der Platz
der unteren Reihe. In Knorke liegt die Linie immer bei halber Frame-Höhe (alle Clients zeichnen so, kein Feld
speichert sie). Umgesetzt: eine Reihe je Seite, Höhe = 2 · max(oben, unten), also **570** bzw. **428** (vorher
1470 bzw. 1508); der Frame schrumpft bei der nächsten Änderung auch darauf. Empfehlung: so lassen; eine Linie
außerhalb der Mitte bräuchte ein neues Feld im Zeitstrahl samt Server-Prüfung und ist als Frage im Backlog.
Dazu: Wo der Entwurf beim Platzmangel links die Linie verschiebt (`layCard`, `shift`), schiebt Knorke die Reihe
nach rechts (Karten ab x 12) und verbreitert den Frame nur rechts (ganze Einheiten; logarithmisch die
Zukunftsfläche).
