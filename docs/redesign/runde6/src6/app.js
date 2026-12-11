/* Runde 6 · Seite: Teile Z / C / I / A / E, Varianten, Links wie #Z2, #C3, #I1, #A4 */
const PARTS = {
	Z: { label: 'Z · Zeitplan', V: ZV, title: 'Zeitplan', intro: 'Ein einfacher Projektplan: Datumsachse, Zeilen, Balken, Meilensteine. Heute wirkt er wie eine Tabellenkalkulation, alle Balken sind gleich, und kein Balken zeigt sein Datum. Alle Varianten zeigen dasselbe Beispiel „Website-Relaunch“ (§7).' },
	C: { label: 'C · Zeitstrahl', V: CV, title: 'Zeitstrahl', intro: 'Eine Linie mit echten Daten, darauf Ereignisse und Zeiträume. Heute nur gelbe Textzettel, die sich überdecken; Zeiträume liegen als dünne Bänder auf der Achse. Alle Varianten zeigen „Deutsche Geschichte nach 1945“ (§7).' },
	I: { label: 'I · Anlegen', V: { I1: { name: 'Eigenes Werkzeug „Zeit“', desc: 'Ein Werkzeug in der Werkzeugleiste (Taste Z) mit beiden Arten als Bild.', pro: ['Am schnellsten zu finden; eine Taste.', 'Zeigt beide Arten nebeneinander, die Namen verwechseln sich nicht.'], con: ['Ein Werkzeug mehr in der Leiste.', 'Tabelle, Mindmap und Organigramm bleiben woanders.'] }, I2: { name: 'Galerie „Einfügen“', desc: 'Der Knopf „Einfügen“ öffnet eine Galerie aller Diagramme mit Vorschau und einem Satz.', pro: ['Ein Ort für alle Diagramme; wächst mit.', 'Vorschau erklärt ohne Worte.'], con: ['Ein Klick mehr als I1.', 'Wer „Zeitplan“ sucht, muss wissen, dass er unter „Einfügen“ liegt.'] }, I3: { name: 'Galerie mit Startkarte', desc: 'Wie I2; das neue Objekt fragt einmal Start, Einheit und Länge (Zeitstrahl: Von, Bis, Einheit).', pro: ['Kein leerer Zeitstrahl am falschen Ort der Geschichte.', 'Datum gleich im richtigen Format.'], con: ['Ein Schritt mehr (überspringbar).'] } }, title: 'Anlegen', intro: 'Ablauf 1 aus §6: Wo finde ich Zeitplan und Zeitstrahl, und was sehe ich direkt danach? Vorschlag zu §3.4 Punkt 8: „Zeitplan“ heißt künftig „Projektplan“, damit er nicht mit dem Zeitstrahl verwechselt wird (englisch bleibt „Timeline“ → „Project plan“).' },
	A: { label: 'A · Abläufe', V: { A0: { name: 'Zum Ausprobieren', desc: 'Klickbarer Zeitplan und Zeitstrahl.' }, A2: { name: 'Zeitplan: Balken, Dauer, Meilenstein, Zeile', desc: 'Ablauf 2' }, A3: { name: 'Zeitplan: Einheit umstellen', desc: 'Ablauf 3' }, A4: { name: 'Zeitstrahl: Ereignis mit Bild', desc: 'Ablauf 4' }, A5: { name: 'Zeitstrahl: Zeitraum', desc: 'Ablauf 5' }, A6: { name: 'Zeitstrahl: viele Ereignisse', desc: 'Ablauf 6' }, A7: { name: 'Tablet mit Stift', desc: 'Ablauf 7' }, A8: { name: 'Telefon', desc: 'Ablauf 8' } }, title: 'Abläufe', intro: 'Die Abläufe 2–8 aus §6 als Bildfolgen (Ablauf 1 steht unter I). Gezeigt mit Z1 und C1; die Bedienung gilt gleich für alle Varianten.' },
	E: { label: 'E · Empfehlung', title: 'Empfehlung · entschieden am 06.12.2026', intro: 'Entschieden wie empfohlen, auch alle Fragen F1–F14. Z1 als Grundform mit dem Meilenstein über alle Zeilen aus Z3 und der Tabelle aus Z2 als zuschaltbare Ansicht. C1 als Grundform, C2 als Ansicht „Spuren“, C3 automatisch auf dem Telefon. Anlegen über I3. Bedienung überall: Überfahren zeigt, Ziehen legt an, Kontextleiste ändert, Plakette nennt Daten. Werte stehen in runde6.md als Tabellen.' },
};
const FLOW = { I1: () => flowI1(), I2: () => flowI2(), I3: () => flowI3(), A2: () => flowA2(), A3: () => flowA3(), A4: () => flowA4(), A5: () => flowA5(), A6: () => flowA6(), A7: () => flowA7(), A8: () => flowA8(), A0: () => pageDemo() };
let ST = { p: 'Z', v: 'O' };
function parseHash() {
	const h = (location.hash || '').slice(1).toUpperCase();
	if (h === 'E') return { p: 'E', v: 'E' };
	if (/^[ZCIA]$/.test(h)) return { p: h, v: 'O' };
	if (/^[ZCIA]\d$/.test(h) && PARTS[h[0]].V[h]) return { p: h[0], v: h };
	return null;
}
function go(p, v) { ST = { p, v }; try { history.replaceState(null, '', '#' + (v === 'O' ? p : v)); localStorage.setItem('knorke-r6', JSON.stringify(ST)); } catch (e) { } render(); window.scrollTo(0, 0); }
function header() {
	const P = PARTS[ST.p], list = P.V ? Object.keys(P.V) : [];
	return `<div class="hrow"><div class="brand">Knorke <span>· Runde 6</span></div>
	<div class="seg" role="tablist" aria-label="Teil">${Object.entries(PARTS).map(([k, v]) => `<button role="tab" aria-selected="${ST.p === k}" data-part="${k}">${v.label}</button>`).join('')}</div>
	${list.length ? `<nav class="pills" aria-label="Varianten"><button data-v="O" aria-current="${ST.v === 'O'}">Übersicht</button>${list.map(c => `<button data-v="${c}" aria-current="${ST.v === c}" class="code">${c}</button>`).join('')}</nav>` : ''}</div>`;
}
const hero = (code, name, desc, V) => `<div class="hero" data-od-id="hero-${code.toLowerCase()}"><div class="bigcode" aria-label="Variante ${code}">${code}</div><div><h2>${name}</h2><p>${desc}</p>${V ? proCon(V) : ''}</div></div>`;
function overview(p) {
	if (p === 'Z') return sec('Alle vier nebeneinander', overviewZ());
	if (p === 'C') return sec('Alle vier nebeneinander', overviewC());
	return '';
}
function vlist(P) { return sec('Varianten', `<ul class="vlist">${Object.entries(P.V).map(([k, v]) => `<li><a class="code-s" href="#${k}" data-go="${k}">${k}</a><div><b>${v.name}</b><p>${v.desc}</p></div></li>`).join('')}</ul>`); }
function pageE() {
	const rows = [
		['Z-a', 'Balken aufziehen, Geisterbalken mit „+“', 'muss', 'Ohne ihn bleibt nur der Rechtsklick.'],
		['Z-b', 'Daten sichtbar: Plakette beim Ziehen, Felder in der Kontextleiste', 'muss', 'Größter Mangel heute (§3.4 Punkt 3).'],
		['Z-c', 'Fortschritt 0–100 %', 'schoen', 'Billig zu bauen, oft gewünscht.'],
		['Z-d', 'Verantwortlich (Avatar)', 'schoen', 'Nur mit Personen des Boards.'],
		['Z-e', 'Abhängigkeiten mit Warnung', 'schoen', 'Warnung ja; Nachfolger mitschieben erst später (F6).'],
		['Z-f', 'Phasen mit Sammelbalken', 'schoen', 'In der Tabellenansicht (Z2).'],
		['Z-g', 'Einheit am Achsenkopf, Quartal, KW, Heute beschriftet', 'muss', 'Einheit und Heute: muss. Wochenenden getönt nur bei „Tag“.'],
		['Z-h', 'Meilenstein mit Datum; optional über alle Zeilen', 'muss', 'Datum sichtbar: muss. Linie über alle: schön.'],
		['Z-i', 'Tabelle links', 'schoen', 'Als Ansicht, nicht als Standard.'],
		['C-a', 'Vier Arten: Punkt, Karte, Bildkarte, groß', 'muss', 'Antwort auf „kann lediglich Textereignisse“.'],
		['C-b', 'Symbol und Farbe je Ereignis', 'muss', 'Symbol über die Kategorie vorbelegt.'],
		['C-c', 'Kategorien mit Legende; Spuren als Ansicht', 'muss', 'Legende muss, Spuren (C2) schön.'],
		['C-d', 'Kein Überdecken (Etagen, Zahl beim Herauszoomen)', 'muss', '§3.4 Punkt 6.'],
		['C-e', 'Epochen auf der Linie', 'muss', '§3.4 Punkt 7 und 16.'],
		['C-f', 'Unsichere Daten („um 1500“)', 'schoen', 'Als Klammer um den Punkt; nicht gezeigt (F9).'],
		['C-g', 'Senkrecht', 'muss', 'Fürs Telefon nötig; auf dem Board schön.'],
		['C-h', 'Vorführmodus', 'schoen', 'Knopf in der Kontextleiste vorgesehen.'],
		['C-i', 'Link oder Quelle', 'schoen', 'Nötig für Bildquellen (Lizenz!).'],
		['neu', 'Zeitstrahl wächst nach beiden Seiten (Enden ziehen)', 'muss', '§3.4 Punkt 13.'],
		['neu', 'Foto auf die Linie ziehen = Bildkarte', 'schoen', 'Schnellster Weg zu einem Bild.'],
	];
	return sec('Auf einen Blick', `<div class="tiles">${tile(fit(planFn('Z1', { edit: true, msAll: true }, (() => { const p = clone(PLAN); p.rows[5].ms[0].all = true; return p; })()), { w: 1360 }), 'full', 'Zeitplan: Z1, hier mit „Go-live“ als Linie über alle Zeilen (aus Z3; in Z1 zeichnet sich der Meilenstein dann als gestrichelte Senkrechte).')}${tile(fit(chronFn('C1'), { w: 1360 }), 'full', 'Zeitstrahl: C1')}</div>`)
		+ sec('Neue Funktionen: nötig oder schön zu haben', `<table class="feat"><thead><tr><th>Kürzel</th><th>Funktion</th><th>Einstufung</th><th>Warum</th></tr></thead><tbody>${rows.map(r => `<tr><td><b>${r[0]}</b></td><td>${r[1]}</td><td><span class="tag ${r[2]}">${r[2] === 'muss' ? 'unverzichtbar' : 'schön zu haben'}</span></td><td>${r[3]}</td></tr>`).join('')}</tbody></table>`);
}
function render() {
	resetTiles();
	document.getElementById('hdr').innerHTML = header();
	const P = PARTS[ST.p], m = document.getElementById('main');
	if (ST.p === 'E') m.innerHTML = hero('E', P.title, P.intro) + pageE();
	else if (ST.v === 'O') m.innerHTML = hero(ST.p, P.title, P.intro) + overview(ST.p) + vlist(P);
	else {
		const v = P.V[ST.v];
		const body = ST.p === 'Z' ? zPage(ST.v) : ST.p === 'C' ? cPage(ST.v) : FLOW[ST.v]();
		m.innerHTML = hero(ST.v, v.name, ST.p === 'A' ? P.intro : v.desc, ST.p === 'A' ? null : v) + body;
	}
	m.querySelectorAll('canvas[data-t]').forEach(cv => paint(cv, TILES[+cv.dataset.t]));
	if (ST.v === 'A0') { demoInit(); chronInit(); }
}
/* Bilder kommen asynchron: danach einmal neu zeichnen */
Object.values(IMGS).forEach(im => { if (!im.complete) im.addEventListener('load', () => document.querySelectorAll('canvas[data-t]').forEach(cv => paint(cv, TILES[+cv.dataset.t]))); });
document.addEventListener('click', e => {
	const p = e.target.closest('[data-part]'); if (p) return go(p.dataset.part, p.dataset.part === 'E' ? 'E' : 'O');
	const v = e.target.closest('[data-v]'); if (v) return go(ST.p, v.dataset.v);
	const g = e.target.closest('[data-go]'); if (g) { e.preventDefault(); return go(g.dataset.go[0], g.dataset.go); }
});
document.addEventListener('keydown', e => {
	if (e.altKey || e.ctrlKey || e.metaKey || ST.p === 'E' || (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft')) return;
	if (e.target.closest && e.target.closest('canvas, input')) return;
	const list = ['O', ...Object.keys(PARTS[ST.p].V)], i = list.indexOf(ST.v);
	go(ST.p, list[(i + (e.key === 'ArrowRight' ? 1 : -1) + list.length) % list.length]);
});
window.addEventListener('hashchange', () => { const h = parseHash(); if (h && (h.p !== ST.p || h.v !== ST.v)) { ST = h; render(); } });
{ let s = parseHash(); if (!s) { try { s = JSON.parse(localStorage.getItem('knorke-r6')); } catch (e) { } } if (s && PARTS[s.p]) ST = s; render(); }
