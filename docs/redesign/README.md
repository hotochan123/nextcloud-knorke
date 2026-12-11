# Redesign 2026-10

Entwurf aus der OpenDesign-Runde vom 29.10.2026. Er wird in den Backlog-Zeilen „Redesign …“ umgesetzt (grill-me `redesign-umsetzung`).

- `index.html`: Prototyp mit den Ansichten P1–P12, im Browser öffnen; Deep-Links wie `index.html#P7`.
- `tokens.css`: Farben, Abstände, Radien, Ebenen, Schrift.
- `zuordnung.md`: jedes Bedienelement von heute mit seinem neuen Ort.
- `UEBERGABE.md`: der Auftrag an OpenDesign mit den Vorschlägen V1–V17; Entscheidungen in Abschnitt 10.
- `heute-tokens.css` und `screenshots/`: der Stand vor dem Redesign.

Dunkelmodus nur in Variante (b): Die Leinwand bleibt hell, die Leisten werden dunkelgrau. Variante (a) im Prototyp gilt nicht.

Wo eine Backlog-Zeile vom Entwurf abweicht, gilt die Zeile. Abweichungen gibt es zum Beispiel bei den alten Palettenfarben, bei der Notiz-Textgröße bestehender Notizen, beim Frame-Namen über dem Frame und bei Arial auf der Leinwand.

## Runde 3 (01.11.2026): Notizen, Grundformen, Verbinder

`runde3/`: `runde3.html` (Teile N, F, V, D; Deep-Links wie `runde3.html#N4`), `runde3.md` (je Variante Für/Wider und am Ende die Werte-Tabellen), `UEBERGABE-3.md` (der Auftrag). Gewählt in grill-me `redesign-runde-3`: N4 mit Eselsohr (N2c), F4, V6. Umgesetzt in den Backlog-Zeilen „Redesign notes“, „Redesign shapes“, „Redesign connectors“.

Abweichungen von `runde3.md`: Knorke ist noch nicht produktiv, deshalb gilt der neue Look auch für bestehende Boards (auch der dunkelgraue Rand bestehender Formen); die Hinweise „Bestehende Boards“ und „nur neue Formen“ gelten nicht. Das Eselsohr hat jede Notiz.

## Runde 4 (01.11.2026): Notizblock, Frames, Swimlanes, Tabellen, Mindmaps, Organigramm

`runde4/`: `runde4.html` (Teile B, R, S, T, M, O, D; Deep-Links wie `runde4.html#S4`), `runde4.md` (je Variante Für/Wider und am Ende die Werte-Tabellen), `UEBERGABE-4.md` (der Auftrag). Gewählt in grill-me `redesign-runde-4`: B4, R4 mit der empfohlenen Auswahl, S4, T3 mit Schalter Kopfspalte, M3, O1 mit grauer Rolle 14. Umgesetzt in den Backlog-Zeilen „Redesign frames“, „Redesign swimlanes“, „Redesign note pad“, „Redesign tables“, „Redesign mind maps and org charts“.

Abweichungen von `runde4.md`:
- Swimlanes: Die Bahnnamen bleiben gedreht (−90°), fett 16. Die Kopfspalte bleibt 48 breit statt 140, Bahngruppen ebenfalls 48 breit und gedreht. Spaltennamen bleiben waagrecht. Sonst gilt S4 (Tönung, Trenner, keine Linie an den Köpfen).
- Runde Griffe (12 px, mit Stift/Finger 16 px) gelten für alle Objekte, nicht nur für Frames. Die „+“-Knöpfe (24 px mit Plus) gelten für Tabellen, Swimlanes und Mindmaps.
- Der neue Look gilt auch für bestehende Boards (Knorke ist nicht produktiv).

## Runde 5 (02.11.2026): Admin-Seite und Logo

`runde5/`: `runde5.html` (Teile A und L; Deep-Links wie `runde5.html#A3`, `#L7`), `runde5.md` (je Variante Für/Wider und am Ende die Werte-Tabellen), `UEBERGABE-5.md` (der Auftrag), `L7/` (die drei einfarbigen Logo-Dateien). Gewählt in grill-me `redesign-runde-5`: A3, L7 mit bunter Fassung. Umgesetzt in den Backlog-Zeilen „Redesign admin page“ und „Redesign logo“.

## Runde 6 (06.12.2026): Zeitplan und Zeitstrahl

`runde6/`: `UEBERGABE-6.md` (der Auftrag, diesmal mit neuen Funktionen und Bildfolgen der Abläufe) und `screenshots/heute/` (12 Bilder vom Stand 0.5.0). In Open Design liegt das als Projekt `knorke-zeit-ux` („Knorke Zeitplan & Zeitstrahl“), ohne Verweise auf die alten Runden: Die Übergabe nennt die festen Werte der übrigen Objekte selbst (§2.1).

Entschieden am 06.12.2026 in Open Design: Z1, C1, I3, die Fragen F1–F14 wie empfohlen; „Zeitplan“ heißt künftig „Projektplan“. Zurück kamen `UEBERGABE-implementierung-zeit.md` (Einstieg für die Umsetzung, Schritte 0–7 mit „Fertig, wenn“), `runde6.md` (Werte, verbindlich), `runde6.html` (Varianten und Abläufe), `src6/` (Anschauung, kein Vorbild), `bilder/` (Beispielfotos: Mauerfall Bundesarchiv Bild 183-1989-1110-018, Klaus Oberst, CC BY-SA 3.0 DE; Mondlandung NASA, gemeinfrei) und `quellen/` (Phosphor, MIT). Umgesetzt in der Backlog-Kette „Projektplan/Zeitstrahl“ (Schritte 0–7).

## Runde 6b (07.12.2026): Projektplan und Zeitstrahl nachschärfen

`runde6b/`: `UEBERGABE-6b.md` (der Auftrag, zum Ansehen auch als `auftrag.html`) und `screenshots/heute/` (15 Bilder vom umgesetzten Stand). Es geht um zwei Punkte: Viele Ereignisse dicht beieinander auf dem Zeitstrahl (Varianten D) und Balken, die sich ganz aus dem Projektplan ziehen lassen (Varianten R). In Open Design liegt das als Projekt `knorke-zeit-6b`, mit der entschiedenen Runde 6 als `basis/`.

Entschieden am 07.12.2026 in Open Design: D3 „Lupe auf der Linie“ mit Anker A1 und R3 „Angebot am Rand“ mit zweiter Bahn bei Überschneidung, F15–F21 wie empfohlen. Zurück kamen `UEBERGABE-implementierung-6b.md` (Einstieg für die Umsetzung, Schritte 0–11 mit „Fertig, wenn“, Texte DE/EN), `runde6b.md` (Werte, verbindlich), `runde6b.html` (Varianten und Abläufe) und `src6b/` (Entwurf auf Canvas 2D; die Rechenwege `pav`, `fan`, `lensFor` u. a. dürfen übernommen werden). `basis` ist ein Link auf `../runde6`, damit die Verweise stimmen und `node src6b/build6b.mjs` die Seite baut. Umgesetzt in den Backlog-Ketten „Projektplan 6b“ (Schritte 1–4) und „Zeitstrahl 6b“ (Schritte 0 und 5–11).

`UX-VORSCHLAEGE-2026-12.md`: Vorschläge U1–U13 für die Bedienung der ganzen Oberfläche, noch nicht entschieden.
