# Knorke: Projektplan und Zeitstrahl nachschärfen (Runde 6b)

Stand 07.12.2026. Knorke ist ein Whiteboard in Nextcloud. Runde 6 hat Projektplan (früher „Zeitplan“) und Zeitstrahl neu gestaltet. Die Entscheidung steht in `basis/runde6.md` unter „Empfehlung (entschieden)“, das Aussehen in `basis/runde6.html`. Beides ist inzwischen **umgesetzt**. Die Bilder in `screenshots/heute/` zeigen den echten Stand vom 07.12.2026.

Die Person ist damit noch nicht ganz zufrieden: *„Da sind noch Unstimmigkeiten. Vor allem, wenn sich Ereignisse auf dem Zeitstrahl verdichten. Auch bin ich nicht happy, dass sich Balken aus dem Projektplan einfach komplett herausziehen lassen.“*

Dieser Auftrag betrifft **nur** diese zwei Punkte. Alles andere aus Runde 6 bleibt gültig: Farben, Karten, Linie, Achse, Bedienung. Ändere es nur, wenn es für die Lösung nötig ist, und sag dann, was und warum.

**Ergebnis:**
- `runde6b.html` mit den Varianten, Links wie `#D2` oder `#R1`;
- `runde6b.md`: je Variante Für und Wider, am Ende eine Empfehlung mit Werten (Maße, Abstände, Zoomschwellen, Farben aus der Palette) als Tabellen, damit sie sich direkt umsetzen lässt.

Zeig **Varianten nebeneinander**, jede mit Kürzel und immer neben **D0 / R0 = heute**. Die Person ist keine Designerin und keine Entwicklerin. Sie entscheidet, indem sie auf Varianten zeigt. Erkläre deshalb in einfachen Worten, worin sich die Varianten unterscheiden. Abläufe zeigst du als **Bildfolgen** (Schritt 1 → 2 → 3). Lade keine Ressourcen aus dem Netz. Symbole: Phosphor (Regular), liegt in `basis/quellen/`.

## 1. Zeitstrahl: viele Ereignisse dicht beieinander (D)

### 1.1 Beispiele

Für die Entwürfe nimmst du diese beiden echten Fälle, die Daten stehen in §4:

- **„Deutsche Geschichte seit 1945“**: 80 Jahre auf einer Jahreslinie, 40 Ereignisse in vier Kategorien und drei Epochen. Allein 1989/90 hat 11 Ereignisse, die 1960er sind locker verteilt.
- **„Herbst 1989“**: eine Monatslinie mit 16 Ereignissen in vier Monaten, davon fünf zwischen dem 4. und 10. November.

### 1.2 Was heute stört (Bilder 10–17)

1. **Türme.**
   - Liegen Ereignisse eng, stapeln sich ihre Karten in bis zu acht Etagen über und unter der Linie (13, 13b, 17).
   - Der Frame wächst dabei auf 1430 hoch, „Herbst 1989“ wird ein schmaler hoher Kasten (16).
   - Man muss weit scrollen, und die Linie liegt nicht mehr im Blick.
2. **Stiele quer durch fremde Karten.**
   - Die Stiele der oberen Etagen laufen senkrecht durch die Karten darunter und durch deren Text, etwa „Montagsdemo Leipzig“ und „Ungarn öffnet die Grenze“ (13, 14, 17).
   - Man sieht nicht mehr, welche Karte zu welchem Punkt gehört.
3. **Punkte verklumpen.** Zehn Punkte auf 1,5 Jahren (120 px) liegen als Perlenkette übereinander, bei „Herbst 1989“ ganz (14, 17).
4. **Leere Kästen bei mittlerem Zoom.**
   - Bei 45 % sind die Karten noch da, ihr Text aber nicht mehr, weil Text erst ab 7 Bildschirm-px erscheint (12, 16).
   - Es bleiben Türme aus leeren weißen Kästen mit farbigem Punkt.
5. **Zahlen bei kleinem Zoom.**
   - Unter 40 % werden aus Karten Punkte und aus nahen Punkten Zahlenkreise (11).
   - Die Kreise liegen auf dem Epochenband und sind teils angeschnitten („10“ liest sich nicht).
   - Was sich hinter einer Zahl verbirgt, sieht man erst nach dem Hineinzoomen.
6. **Gesamtansicht ohne Aussage.**
   - Eingepasst (21 %, Bild 10) ist der ganze Zeitstrahl ein grauer Strich mit Pünktchen.
   - Es fehlt eine Übersicht: wo viel passiert, welche Kategorien, welche Epochen.
7. **Epochen und Stiele.**
   - Der Name einer Epoche auf der Linie wird von Stielen durchkreuzt, etwa „Egon Krenz Generalsekretär“ (17).
   - Drei Epochen machen die Linie zu einem breiten grauen Balken, auf dem die Punkte schlecht zu sehen sind (14, 15).
8. **Leere Länge.** „Herbst 1989“ reicht bis September 1990, obwohl das letzte Ereignis im Dezember liegt. Zwei Drittel der Linie sind leer (16, 17).

### 1.3 Was wir uns wünschen

- Auch 10–15 Ereignisse auf engem Raum bleiben **lesbar und zuordenbar**: Zu jeder Karte sieht man sofort ihren Punkt und ihr Datum.
- Der Zeitstrahl bleibt **flach**, also nicht viel höher als heute ein leerer (360). Ein dichter Abschnitt darf mehr Platz brauchen, aber nicht das Ganze verzerren.
- **Jeder Zoom zeigt etwas Sinnvolles**, nie leere Kästen und nie einen nackten Strich.
- Ein Klick oder ein Überfahren macht eine verdichtete Stelle sichtbar, **ohne** dass man zoomen muss.
- Bearbeiten bleibt wie in Runde 6: Klick auf die Linie legt ein Ereignis an, Ziehen verschiebt das Datum.

### 1.4 Ideen

Diese Ideen darfst du verwerfen, kombinieren oder durch bessere ersetzen.

- **D-a Fächer statt Turm:** Die Karten einer dichten Stelle stehen nebeneinander, versetzt über einen breiteren Bereich. Ihre Stiele knicken schräg zum Punkt und kreuzen sich nie.
- **D-b Gruppe:**
  - Ab n Ereignissen auf engem Raum steht eine Sammelkarte „1989/90 · 11 Ereignisse“ mit den ersten Titeln.
  - Klick klappt sie auf: als Liste, als Fächer oder als Lupe.
- **D-c Lupe auf der Linie:**
  - Ein dichter Abschnitt wird auf der Linie gedehnt, wie eine Fischaugen-Linse oder ein gestauchter Rest, mit sichtbarem Maßstabswechsel.
  - Das ist verwandt mit „logarithmisch“, aber nur an der dichten Stelle.
- **D-d Kompakte Karten:** Bei Dichte werden Karten schmal, nur Titel ohne Datum, das Datum steht am Punkt. Oder Titel stehen schräg oder senkrecht an der Linie.
- **D-e Spuren:**
  - Jede Kategorie bekommt eine eigene Bahn über oder unter der Linie.
  - Das gibt es schon als eigene Ansicht „Spuren“ (Runde 6, A8). Vielleicht gehört es in die Leinwand.
- **D-f Übersicht:**
  - Beim kleinen Zoom gibt es eine Dichtekurve oder Balken je Jahr in Kategorienfarben, die Epochenbänder und Namen der großen Ereignisse.
  - So sieht man auch eingepasst, wo etwas passiert.
- **D-g Zahlenkreis mit Inhalt:** Überfahren oder Antippen zeigt eine Liste der verborgenen Titel, ein Klick darin springt zum Ereignis.
- **D-h Länge nach Inhalt:** Die Linie endet kurz nach dem letzten Ereignis. Eine leere Strecke zeigt nur ein „später“-Griff an.

### 1.5 Was die Entwürfe zeigen müssen

Für jede Variante **D1 …**:

- „Deutsche Geschichte“ bei **100 %, 70 %, 45 %, 30 %** und **eingepasst** (Bildschirm 1440 × 900);
- „Herbst 1989“ bei **100 %** und **eingepasst**;
- die Bildfolge: dichte Stelle sehen → aufklappen oder hineinsehen → ein Ereignis wählen → wieder zu;
- die Bildfolge: ein neues Ereignis mitten in eine dichte Stelle legen (Wohin geht die Karte? Was passiert mit den anderen?);
- auf dem Telefon (390 breit, senkrecht nach Runde 6): eine dichte Stelle;
- die Höhe des Frames in jeder Variante, als Zahl.

## 2. Projektplan: Balken aus dem Plan ziehen (R)

### 2.1 Was heute passiert (Bilder 20–25)

- Einen Balken kann man beim Ziehen über den Rand hinaus und ganz aus dem Plan ziehen (22, 23).
- Lässt man ihn außerhalb los, **gehört er nicht mehr zum Plan** (24):
  - Er wird eine gewöhnliche Form „Nutzertests“, ohne Daten, ohne Fortschritt und im Stil einer Form.
  - Seine Abhängigkeit wird ein gewöhnlicher Verbinder.
  - Rückgängig holt ihn zurück, aber man merkt den Fehler leicht nicht.
- Dasselbe gilt nach rechts über das Ende der Achse (25).
- Während des Ziehens:
  - Die Plakette zeigt weiter Daten („Mar 8–19, 2027“), obwohl der Balken schon über dem Rand liegt.
  - Der Balken legt sich über einen anderen („Schulung Redaktion“, 22).
- Nebenbei: Ein Meilenstein ganz rechts am Rand zeigt seinen Namen nur als „…“ (20).

### 2.2 Was wir uns wünschen

- Ein Balken bleibt beim Ziehen **im Plan**. Das Ziehen ändert nur Datum und Zeile.
- Man soll trotzdem verstehen, was am Rand passiert:
  - Was passiert am Ende der Achse? Wächst der Plan, stoppt der Balken, oder gibt es einen „später“-Hinweis wie beim Zeitstrahl?
  - Was passiert unter der letzten Zeile? Kommt eine neue Zeile dazu, oder bleibt der Balken in der letzten?
  - Was passiert links vor dem Start?
- Soll es einen **bewussten Weg** geben, einen Balken aus dem Plan zu holen, etwa „Als Form herauslösen“ im Menü „⋯“ oder mit einer gehaltenen Taste? Oder soll das gar nicht gehen? Gib eine Empfehlung.
- Was zeigt die Plakette, wenn der Balken an einen Rand stößt?
- Der Balken soll beim Loslassen nicht unbemerkt auf einem anderen liegen: Er weicht aus, die Zeile wird höher, oder es gibt eine Warnung.
- Dieselben Fragen gelten für Meilensteine und, wenn es passt, für Ereignisse und Epochen beim Zeitstrahl. Heute rasten die auf der Linie ein. Prüfe, ob sie sich ebenfalls herausziehen lassen, und behandle sie gleich.

### 2.3 Was die Entwürfe zeigen müssen

Für jede Variante **R1 …**: Bildfolgen für

- Ziehen nach unten über die letzte Zeile;
- Ziehen nach rechts über das Ende;
- Ziehen nach links vor den Start;
- Ablegen auf einem anderen Balken;
- falls vorgesehen: den bewussten Weg heraus.

Dazu die Kontextleiste oder Plakette in jedem Schritt.

## 3. Rahmen

- Der Plan, die Palette und die Werte aus Runde 6 gelten weiter (`basis/runde6.md`).
- Es geht um das Bild auf der Leinwand. Die Ansichten Tabelle, Spuren und Senkrecht (A8) nur, wo sie zur Lösung beitragen.
- Daten: Nichts darf verloren gehen. Ein Ereignis hat genau ein Datum, ein Balken Start und Ende. Wenn deine Lösung ein neues Feld braucht, etwa „Gruppe aufgeklappt“, sag, ob es für alle gilt (gespeichert) oder nur für mich (Ansicht).

## 4. Daten der Beispiele

**Kategorien:** Politik (Koralle), Gesellschaft (Salbei), Technik (Indigo), Kultur (Orange).

**Deutsche Geschichte seit 1945** (Jahreslinie ab 1945):

- **Epochen:**
  - Bonner Republik 1949–1990 (Indigo)
  - Wirtschaftswunder 1950–1966 (Salbei)
  - Kalter Krieg 1947–1991 (Grau)
- **Ereignisse:** In Klammern steht die Kategorie. „groß“ ist ein großes Ereignis, „Bild“ eine Bildkarte; das Bild liegt in `basis/bilder/`.
  - **1945–1958:**
    - 08.05.1945 Kriegsende (P)
    - 20.06.1948 Währungsreform (P)
    - 24.06.1948 Berlin-Blockade beginnt (P)
    - 23.05.1949 Grundgesetz (P, groß)
    - 07.10.1949 Gründung der DDR (P)
    - 04.07.1954 Wunder von Bern (K)
    - 05.08.1955 VW Käfer Nr. 1 000 000 (G)
    - 25.03.1957 Römische Verträge (P)
  - **1961–1972:**
    - 13.08.1961 Mauerbau (P)
    - 26.10.1962 Spiegel-Affäre (P)
    - 26.06.1963 Kennedy in Berlin (P)
    - 25.08.1967 Farbfernsehen startet (T)
    - 11.04.1968 Attentat auf Dutschke (G)
    - 21.07.1969 Mondlandung im Fernsehen (T)
    - 07.12.1970 Kniefall von Warschau (P)
    - 05.09.1972 Olympia-Attentat München (G)
  - **1974–1986:**
    - 07.07.1974 Weltmeister 1974 (K)
    - 18.10.1977 Deutscher Herbst (P)
    - 06.03.1983 Grüne im Bundestag (P)
    - 26.04.1986 Tschernobyl (T)
  - **1989:**
    - 02.05.1989 Ungarn öffnet die Grenze (P)
    - 19.08.1989 Paneuropäisches Picknick (P)
    - 09.10.1989 Montagsdemo Leipzig (G)
    - 04.11.1989 Alexanderplatz-Demo (G)
    - 09.11.1989 Mauerfall (P, Bild)
    - 22.12.1989 Brandenburger Tor offen (P)
  - **1990–1991:**
    - 18.03.1990 Volkskammerwahl (P)
    - 01.07.1990 Währungsunion (P)
    - 08.07.1990 Weltmeister 1990 (K)
    - 12.09.1990 Zwei-plus-Vier-Vertrag (P)
    - 03.10.1990 Deutsche Einheit (P, groß)
    - 20.06.1991 Hauptstadtbeschluss (P)
  - **1999–2020:**
    - 01.01.1999 Euro als Buchgeld (G)
    - 01.01.2002 Euro als Bargeld (G)
    - 22.11.2005 Erste Bundeskanzlerin (P)
    - 09.06.2006 Sommermärchen (K)
    - 11.03.2011 Atomausstieg beschlossen (T)
    - 13.07.2014 Weltmeister 2014 (K)
    - 04.09.2015 Grenzöffnung für Geflüchtete (G)
    - 22.03.2020 Erster Lockdown (G)

**Herbst 1989** (Monatslinie ab September 1989):

- **Epoche:** Egon Krenz Generalsekretär, 18.10.–03.12.1989 (Koralle)
- **Ereignisse:**
  - **September:**
    - 04.09. Erste Montagsdemo (G)
    - 30.09. Genscher in Prag (P)
  - **Oktober:**
    - 07.10. 40 Jahre DDR (P)
    - 09.10. Leipzig: 70 000 (G)
    - 16.10. Leipzig: 120 000 (G)
    - 18.10. Honecker tritt zurück (P)
  - **November:**
    - 04.11. Alexanderplatz (G)
    - 07.11. Regierung tritt zurück (P)
    - 08.11. Politbüro tritt zurück (P)
    - 09.11. Mauerfall (P, groß)
    - 10.11. Kohl in Berlin (P)
    - 13.11. Modrow Ministerpräsident (P)
    - 28.11. Zehn-Punkte-Programm (P)
  - **Dezember:**
    - 01.12. Führungsanspruch gestrichen (P)
    - 07.12. Runder Tisch (P)
    - 22.12. Brandenburger Tor (G)

**Projektplan „Website-Relaunch“** (Wochen ab 04.01.2027):

- **Zeilen:** Konzept, Design, Entwicklung, Test, Launch.
- **Balken:**
  - Anforderungen (100 %)
  - Workshop Zielgruppen (60 %)
  - Wireframes (40 %)
  - Visuelles Design
  - Frontend-Umsetzung
  - Nutzertests
  - Schulung Redaktion
- **Meilensteine:** Design-Freigabe, Go-live (über alle Zeilen).
- **Abhängigkeiten:** Visuelles Design → Frontend-Umsetzung → Nutzertests.

## 5. Bilder (`screenshots/heute/`)

Alle Bilder: Desktop 1440 × 900, englische Oberfläche des Testkontos, Stand 07.12.2026.

| Bild | Inhalt |
|---|---|
| 10 | Deutsche Geschichte, eingepasst (21 %) |
| 11 | dichte Stelle 1989/90 bei 30 %: Zahlenkreise |
| 12 | dichte Stelle bei 45 %: Türme aus leeren Karten |
| 13 | dichte Stelle bei 70 %: Türme, Stiele durch Karten |
| 13b | wie 13, oberer Teil des Turms |
| 14 | dichte Stelle bei 100 % |
| 15 | die lockeren 1960er bei 100 %: so soll es auch dicht aussehen |
| 16 | Herbst 1989, eingepasst (43 %): hoher, schmaler Frame |
| 17 | Herbst 1989 bei 100 % |
| 20 | Projektplan Website-Relaunch |
| 21 | Balken „Nutzertests“ gewählt |
| 22 | beim Ziehen über den Rand: Balken auf „Schulung Redaktion“, Plakette zeigt Daten |
| 23 | ganz draußen beim Ziehen |
| 24 | losgelassen: eine gewöhnliche Form, die Abhängigkeit ein gewöhnlicher Verbinder |
| 25 | „Schulung Redaktion“ nach rechts über das Ende gezogen: ebenfalls herausgelöst |
