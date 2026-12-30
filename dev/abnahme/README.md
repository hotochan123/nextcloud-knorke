<!--
  - SPDX-FileCopyrightText: 2026 hotochan123
  - SPDX-License-Identifier: AGPL-3.0-or-later
-->
# Abnahme-Datensatz

Daten wie auf einem echten Server für die Abnahme vor jedem Release (nc-factory `factory/RULES.md`,
„Acceptance run before every release“). Ausführlich: `docs/ENTWICKLUNG.md` §5.11.

```
KD_NS=faca KD_PORT=18620 dev/up.sh
dev/abnahme/seed.sh faca
```

- `data.mjs` – der Bauplan (Konten, Boardliste, dichtes Board mit Chronik), rein und deterministisch
- `seed.mjs` – lädt ihn über HTTP und occ in den laufenden Stack, idempotent, druckt die Zahlen und die Seiten
- `seed.sh` – Einstieg (`factory.json` `abnahme.seed`), prüft den Namensraum (nie `try`)

Die Seiten (`factory.json` `abnahme.pages`) tragen Platzhalter; der Seed löst sie auf und schreibt sie nach
`dev/.state/<ns>/abnahme-pages.json`.
