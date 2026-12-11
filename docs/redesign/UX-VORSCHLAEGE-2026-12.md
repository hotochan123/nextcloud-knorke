# UX-Overhaul: Vorschläge (Stand 06.12.2026)

Die Runden 1–5 haben das **Aussehen** beruhigt. Dieser Overhaul zielt auf **intuitive Bedienung**: Man soll Knorke ohne Anleitung benutzen können.

Der Kern des Problems: Knorke kann sehr viel (siehe `docs/FEATURES.md`), aber vieles ist nur zu finden, wenn man es schon kennt. Vieles liegt in Werkzeug-Varianten, im Rechtsklick-Menü, hinter „⋯“, auf langem Drücken oder auf Tasten.

Jeder Vorschlag hat ein Kürzel, damit du einzeln Ja oder Nein sagen kannst.

## A. Finden: Wo ist die Funktion?

- **U1 Nichts nur per Rechtsklick.**
  - Jede Aktion bekommt einen sichtbaren Weg: Kontextleiste, „+“ am Objekt oder einen Knopf beim Überfahren.
  - Das Rechtsklick-Menü bleibt als Abkürzung.
  - Betroffen sind heute vor allem:
    - Zeitplan: Balken, Meilenstein.
    - Zeitstrahl: Ereignis, Zeitraum, Abstände.
    - Swimlanes: Bahn- und Spaltengruppen.
    - Tabellen und Mindmaps: Zeilen und Knoten mittendrin.
    - Raster: „Raster zeigen“, „Am Raster ausrichten“.
    - Mausrad-Einstellung.
- **U2 Einfügen-Galerie statt versteckter Varianten.**
  - Zeitplan, Zeitstrahl und Swimlanes stecken heute im Frame-Werkzeug. Tabelle und Mindmap stecken in „Weitere Werkzeuge“.
  - Neu kommt ein Knopf **„Einfügen“**. Er öffnet eine Galerie mit großem Vorschaubild und einem Satz Erklärung je Eintrag:
    - Tabelle, Mindmap, Organigramm;
    - Swimlanes, Zeitplan, Zeitstrahl, BPMN;
    - Notizblock;
    - Vorlagen.
  - Die Werkzeugleiste wird dadurch kürzer und klarer: Auswählen · Hand · Notiz · Form · Text · Stift · Verbinder · Frame · **Einfügen**.
- **U3 Befehlssuche (Strg/⌘+K).**
  - Ein Suchfeld „Was möchtest du tun?“ findet jede Aktion, jedes Werkzeug, jede Vorlage und jeden Export.
  - Treffer zeigen ihr Tastenkürzel, so lernt man die Kürzel nebenbei.
  - Diese eine Änderung macht alle versteckten Funktionen auffindbar.
- **U4 Das „⋯“-Menü des Boards aufräumen.**
  - Exportieren und Importieren bekommen je einen eigenen, beschrifteten Knopf beziehungsweise Dialog: „Speichern als … PNG/SVG/PDF/CSV/BPMN/Datei“ mit Vorschau.
  - Moderieren bekommt ein eigenes Panel statt eines Menüs.

## B. Verstehen: Was passiert hier?

- **U5 Leeres Board mit Startkarten.**
  - Statt nur „Mit einer Vorlage beginnen“ erscheinen 6 große Karten: Brainstorming, Retro, Projektplan, Zeitstrahl, Prozess, Leer.
  - Darunter stehen drei Sätze „So geht's“: Doppelklick legt eine Notiz an, mit der Leertaste schwenkt man, mit „/“ sucht man.
- **U6 Tipps beim ersten Mal.**
  - Beim ersten Anlegen eines Objekttyps erscheint ein kleiner Hinweis direkt daneben, einmal pro Person und Typ.
  - Beispiele: „Zieh in einer Zeile, um einen Balken aufzuziehen“, „Tab legt einen Unterknoten an“.
  - Er lässt sich abschalten.
- **U7 Geisterelemente in leeren Strukturen.**
  - Eine leere Zeile, Tabelle, Mindmap oder ein leerer Zeitstrahl zeigt blass, was als Nächstes geht. Beispiele: „+ Balken“, „+ Ereignis“.
  - Das Geisterelement verschwindet, sobald Inhalt da ist.
- **U8 Rückmeldung bei jedem Schritt.**
  - Beim Ziehen, Rasten und Verbinden steht eine Plakette mit dem Ergebnis: Datum, Größe, „an Raster“.
  - Nach Löschen oder Massenaktionen erscheint ein Hinweis „5 Objekte gelöscht · Rückgängig“.
  - Ein dezenter Speicherstatus zeigt „Gespeichert“.

## C. Tun: Direkt statt über Umwege

- **U9 Ein Bedienmuster für alle Strukturen.**
  - Tabelle, Swimlanes, Mindmap, Organigramm, Zeitplan und Zeitstrahl bedienen sich gleich:
    - „+“ am Rand fügt hinzu;
    - den Kopf zieht man zum Verschieben;
    - ein „⋮“ am Kopf öffnet die Zeilen- oder Spaltenaktionen;
    - Doppelklick bearbeitet den Text;
    - Enter legt das nächste Element an, Tab ein untergeordnetes.
  - Wer eines kann, kann alle.
- **U10 Kontextleiste mit Rangfolge.**
  - Je Objekttyp bleiben 3–4 Hauptaktionen sichtbar, beim ersten Mal mit Beschriftung. Beispiele:
    - beim Balken: Datum, Farbe, Fortschritt;
    - beim Ereignis: Datum, Bild, Kategorie.
  - Der Rest wandert in „⋯“.
  - Was dieses Objekt besonders macht, steht immer vorne.
- **U11 Felder statt Dialoge.** Datum, Größe und Namen tippt man direkt in der Kontextleiste oder am Objekt, nicht in einem Dialog.

## D. Geräte

- **U12 Tablet mit Finger bearbeiten (Option).**
  - Heute dürfen Geräte ohne Stift nur ansehen und abstimmen.
  - Ein „Bearbeiten“-Schalter könnte die einfachen Dinge auch mit dem Finger erlauben: Notizen, Text, Verschieben.
  - Das ist eine Produktentscheidung, sie macht Knorke im Workshop am Tablet viel nützlicher.
- **U13 Telefon: Gliederung als Hauptansicht.** Auf dem Telefon öffnet ein Board zuerst die Gliederung, also eine lesbare Liste. Die Leinwand ist nur einen Tipp entfernt.

## E. Zeitplan und Zeitstrahl

Diese beiden gehen als **Runde 6** an OpenDesign: `runde6/UEBERGABE-6.md`. Darin stehen Aussehen, neue Funktionen (Bilder, Kategorien, Fortschritt, Abhängigkeiten …) und Bildfolgen der Abläufe.

## Vorgeschlagene Reihenfolge

1. Runde 6 (Zeitplan/Zeitstrahl) an OpenDesign. Das läuft parallel.
2. U1 + U9: Grundlage. Danach geht alles sichtbar und überall gleich.
3. U3 Befehlssuche: großer Gewinn für wenig Aufwand.
4. U2 Einfügen-Galerie + U5 leeres Board + U7 Geisterelemente.
5. U10/U11 Kontextleiste.
6. U6, U8, U4.
7. U12/U13 nach eigener Entscheidung.

Für U2, U5, U10 und U4 lohnt sich eine eigene OpenDesign-Runde 7 („Bedienung“), sobald du dich entschieden hast.
