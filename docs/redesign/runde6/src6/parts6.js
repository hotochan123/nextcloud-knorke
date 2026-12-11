/* Runde 6 · Kacheln und Seiten für Z (Zeitplan) und C (Zeitstrahl) */
const IMGR = { mauer: 508 / 800, mond: 966 / 960 };
const MCV = document.createElement('canvas'); MCV.width = MCV.height = 4;
const MC = MCV.getContext('2d'); MC.Z = 1; MC.DPR = 1;
const TILES = []; function resetTiles() { TILES.length = 0; }
/* Kachel: fertige Spezifikation → HTML. cls: full | wide | half | third | narrow */
function tile(spec, cls, cap) { const i = TILES.push(spec) - 1; return `<figure class="tile ${cls || ''}" data-od-id="tile-${i}"><canvas data-t="${i}" role="img" aria-label="${(cap || '').replace(/<[^>]+>/g, '').replace(/"/g, '')}"></canvas>${cap ? `<figcaption>${cap}</figcaption>` : ''}</figure>`; }
/* Ganzes Objekt einpassen. fn(c) zeichnet ab (0,0) und gibt {W,H} zurück; top = Platz für den Reiter */
function fit(fn, o = {}) {
	MC.save(); const d = fn(MC); MC.restore();
	const pad = o.pad ?? 28, top = o.top ?? 40, tw2 = o.w || 1360;
	const z = o.z ?? Math.min(o.maxZ || 1, (tw2 - 2 * pad) / d.W, o.maxH ? (o.maxH - 2 * pad) / (d.H + top) : 9);
	const h = Math.ceil((d.H + top + (o.below || 0)) * z + 2 * pad + (o.extraH || 0));
	return { w: tw2, h, z, ox: (tw2 - d.W * z) / 2, oy: pad + top * z + (o.shiftY || 0), draw: c => { fn(c); if (o.after) o.after(c, d); }, label: o.label ?? `Zoom ${Math.round(z * 100)} %` };
}
/* Ausschnitt um einen Punkt (fx, fy) in Leinwand-Einheiten */
function crop(fn, o) { const z = o.z ?? 1; return { w: o.w, h: o.h, z, ox: o.w / 2 - o.fx * z, oy: o.h / 2 - o.fy * z, draw: fn, label: o.label ?? `Zoom ${Math.round(z * 100)} %` }; }
/* Leisten in Bildschirmkoordinaten über einer Kachel: Zeichnung danach mit z = 1 */
function screen(fn) { return c => { c.save(); c.setTransform(c.DPR, 0, 0, c.DPR, 0, 0); const z = c.Z; c.Z = 1; fn(c); c.Z = z; c.restore(); }; }
const both = (...fs) => c => fs.forEach(f => f(c));
/* Leinwand-Punkt → Bildschirm in einer crop/fit-Kachel */
const toScr = (spec, x, y) => [spec.ox + x * spec.z, spec.oy + y * spec.z];

/* ═════════ Zeitplan ═════════ */
const ZV = {
	Z0: { name: 'Heute', desc: 'So sieht der Zeitplan im Code vom 06.12.2026 aus: graue Achse, gedrehte Zeilennamen, Balken nur über Rechtsklick, kein Datum am Balken.' },
	Z1: { name: 'Ruhig und farbig', desc: 'Jede Zeile hat eine Farbe aus der Palette, ihre Balken tragen sie. Im Balken stehen Name und Daten. Nur die Monatsgrenzen sind deutliche Linien, Wochen sind haarfein. Fortschritt ist eine dunklere Teilfüllung.', pro: ['Daten sind ohne Klick zu lesen.', 'Ruhig, nah an Swimlanes und Formen (gleiche Kante, gleiche Farben).', 'Waagrechte Zeilennamen, auch lange wie „Entwicklung“.'], con: ['Kurze Balken (1 Woche) tragen ihren Namen daneben statt darin.', 'Zeilen sind 80 hoch, damit zwei Textzeilen passen.'] },
	Z2: { name: 'Projektplan mit Tabelle', desc: 'Links eine Tabelle mit Vorgang, Start, Ende und Dauer zum Tippen (Z-i), rechts die Balken. Zeilen sind Phasen mit einem Sammelbalken (Z-f), darunter je Vorgang eine schmale Zeile.', pro: ['Exakt: Daten tippen statt ziehen, auch mit der Tastatur.', 'Phasen lassen sich zuklappen; große Pläne bleiben übersichtlich.', 'Bekannt aus Projektsoftware.'], con: ['Wirkt am meisten nach Tabellenkalkulation, die die Person gerade nicht mag.', 'Name steht nicht am Balken, das Auge springt hin und her.', 'Doppelt so viele Zeilen.'] },
	Z3: { name: 'Roadmap zum Zeigen', desc: 'Zeilen sind getönte Bahnen mit dem Namen oben links. Balken sind Pillen mit kräftigem Rand; der erledigte Teil ist kräftig gefüllt. Monate stehen groß über der Achse, wichtige Meilensteine laufen als Linie über alle Bahnen (Z-h). Verantwortliche als Kreis am Balken (Z-d).', pro: ['Am lebendigsten; eignet sich für Präsentationen und Wände.', 'Fortschritt springt ins Auge.', '„Go-live“ ist von überall zu sehen.'], con: ['Am meisten Farbe; neben vielen Notizen kann es laut werden.', 'Daten stehen neben dem Balken, nicht darin.', 'Name auf zwei Hintergründen (Clip) ist mehr Zeichenaufwand.'] },
};
const PLAN = makePlan();
const planFn = (v, o = {}, P = PLAN) => c => { const L = drawPlan(c, P, v, o); if (o.then) o.then(c, L); return { W: L.W, H: L.H }; };
/* Kontextleiste für einen ausgewählten Balken (Z-b) */
const barCtx = (b, o = {}) => [{ f: 'Start', v: fmt(b.s), i: 'calendar-blank', w: 158, focus: o.f === 's' }, { f: 'Ende', v: fmt(b.e), i: 'calendar-blank', w: 158, focus: o.f === 'e' }, { f: 'Dauer', v: durTxt(b.s, b.e), w: 112, focus: o.f === 'd' }, '|', { sw: o.col || 'rosa' }, { f: 'Fortschritt', v: (b.p || 0) + ' %', w: 104 }, { i: 'user-circle' }, { i: 'chat-circle' }, { i: 'dots-three' }];
const planCtx = (o = {}) => [{ chip: UNIT_N[o.unit || 'week'], caret: true, on: o.unitOn }, '|', { t: 'Balken', i: 'plus', hov: o.hb }, { t: 'Meilenstein', i: 'diamond', on: o.ms }, '|', { i: 'table' }, { i: 'export' }, { i: 'dots-three' }];
/* Balken auswählen: Griffe links und rechts (Anfang/Ende), Kontextleiste darüber */
function selBar(c, L, t, o = {}) { const b = findBar(L, t); selection(c, b.x, b.y, b.w, b.h, { r: 8, touch: o.touch, handles: [[b.x - 4, b.y + b.h / 2], [b.x + b.w + 4, b.y + b.h / 2]] }); return b; }

function zPage(v) {
	const V = ZV[v]; let h = '';
	if (v === 'Z0') {
		h += sec('Heute im Code (Bild 02 und 03)', `<div class="shots"><figure><img src="screenshots/heute/02-zeitplan-voll.png" width="1440" height="900" alt="Zeitplan heute: Website-Relaunch mit fünf Zeilen und farbigen Balken"><figcaption>02 · voller Zeitplan</figcaption></figure><figure><img src="screenshots/heute/03-zeitplan-auswahl.png" width="1440" height="900" alt="Ein Balken ist ausgewählt, die Kontextleiste zeigt kein Datum"><figcaption>03 · ausgewählt: kein Datum</figcaption></figure><figure><img src="screenshots/heute/04-zeitplan-kontextmenue.png" width="1440" height="900" alt="Rechtsklick-Menü mit rund 25 Einträgen"><figcaption>04 · der einzige Weg zum Balken</figcaption></figure></div>`);
		h += sec('Nachgezeichnet mit dem Beispiel aus §7', `<div class="tiles">${tile(fit(planFn('Z0'), { w: 1360, top: 0 }), 'full', 'Z0 · gleiche Daten wie in Z1–Z3, damit der Vergleich fair ist. Balken ohne Datum, Text schrumpft mit der Länge, Meilenstein ohne Datum.')}</div>`);
		return h;
	}
	h += sec('Beim Bearbeiten', `<div class="tiles">${tile(fit(planFn(v, { edit: true }), { w: 1360 }), 'full', `${v} · „Website-Relaunch“, 16 Wochen, Stand im Beispiel 1. Feb. 2027. Einheit am Achsenkopf umschaltbar, „+ Zeile“ unten. Beides fällt im Export weg.`)}</div>`);
	/* Auswahl + Vergleich */
	const sel = c => { const L = drawPlan(c, PLAN, v, { edit: true }); selBar(c, L, 'Wireframes'); return { W: L.W, H: L.H }; };
	const L1 = planLayout(PLAN, v, { edit: true }), b = findBar(L1, 'Wireframes');
	const spec = crop(sel, { w: 900, h: 400, z: 1, fx: b.x + 300, fy: b.y - 20 });
	spec.draw = both(sel, screen(c => { const [sx, sy] = toScr(spec, b.x, b.y); ctxbar(c, Math.max(12, sx - 40), sy - 76, barCtx(b.b)); }));
	h += sec('Ein Balken ist ausgewählt (Z-b)', `<div class="tiles">${tile(spec, 'wide', 'Start, Ende und Dauer stehen als Felder in der Kontextleiste, mit Datumswähler. Griffe links und rechts ändern Anfang und Ende.')}${tile(fit(planFn('Z0'), { w: 440, top: 0 }), 'narrow', 'Zum Vergleich: Z0 heute')}</div>`);
	/* Zoom */
	h += sec('Zoom', `<div class="tiles">${tile(fit(planFn(v, { flat: true }), { w: 440, z: .1, label: 'Zoom 10 % · nur Flächen' }), 'third', zoomNote(v, 10))}${tile(fit(planFn(v), { w: 440, z: .25 }), 'third', zoomNote(v, 25))}${tile(crop(planFn(v), { w: 440, h: 300, z: 2, fx: b.x + 70, fy: b.y + 20 }), 'third', zoomNote(v, 200))}</div>`);
	return h;
}
function zoomNote(v, z) {
	if (z === 10) return 'Frame, getönte Zeilen, Balken als Farbblöcke, Meilensteine als Rauten. Kein Text.';
	if (z === 25) return v === 'Z3' ? 'Bahnen, Monatsnamen und Balken bleiben; Text unter 7 px Bildschirmgröße fällt weg.' : 'Zeilennamen und Monate sind noch zu ahnen, Balken und Farben tragen. Text unter 7 px fällt weg.';
	return 'Linien der Achse bleiben 1 Bildschirm-Pixel; Kanten und Schrift wachsen, wirken aber nicht klobig.';
}

/* ═════════ Zeitstrahl ═════════ */
const CV = {
	C0: { name: 'Heute', desc: 'Eine dünne Linie mit Jahreszahlen, gelbe Zettel mit Datum und Text, abwechselnd oben und unten. Zeiträume sind grüne Bänder auf der Achse. Nahe Daten überdecken sich.' },
	C1: { name: 'Epochen auf der Linie', desc: 'Die Linie selbst wird in Epochen eingefärbt, mit großem Namen (C-e). Ereignisse gibt es in vier Arten: Punkt, Karte, Bildkarte und großes Ereignis (C-a), mit Symbol und Kategorie-Farbe (C-b, C-c). Karten weichen in Etagen aus und bleiben über einen Stiel mit ihrem Punkt verbunden (C-d).', pro: ['Reich und lebendig, aber mit klarer Ordnung: Linie, Epochen, Ereignisse.', 'Nichts überdeckt sich mehr; Etagen entstehen von selbst.', 'Bilder machen Momente wiedererkennbar.'], con: ['Braucht Höhe, wenn viele Karten dicht liegen.', 'Überlappende Epochen (Kalter Krieg) brauchen eine zweite Ebene als Klammer.'] },
	C2: { name: 'Spuren je Kategorie', desc: 'Jede Kategorie bekommt eine eigene Linie (C-c). Ereignisse sind Punkte mit Titel daneben, Bilder als kleines Vorschaubild. Epochen sind getönte Abschnitte hinter allen Spuren.', pro: ['Vergleich zwischen Themen auf einen Blick („Was passierte in der Technik, während …“).', 'Bleibt bei vielen Ereignissen ruhig.'], con: ['Weniger Raum für große Bilder und Text.', 'Mit nur einer Kategorie wirkt es leer.'] },
	C3: { name: 'Senkrecht erzählt', desc: 'Die Zeit läuft von oben nach unten (C-g), Karten stehen rechts, Jahre links. Große Lücken werden gestaucht und beschriftet („12 Jahre später“). Gut für Lebensläufe, Vorführen und das Telefon.', pro: ['Liest sich wie eine Geschichte; ideal fürs Telefon.', 'Karten haben volle Breite für Bilder und Text.'], con: ['Abstände sind nicht mehr maßstabsgetreu.', 'Auf einem breiten Board nimmt es viel Höhe ein.'] },
};
const CHR = makeChron();
const chronFn = (v, o = {}, CH = CHR) => c => { const r = v === 'C0' ? drawC0(c, CH) : v === 'C1' ? drawC1(c, CH, o) : v === 'C2' ? drawC2(c, CH, o) : drawC3(c, CH, o); if (o.then) o.then(c, r); return r; };
const chronCtx = (o = {}) => [{ f: 'Von', v: o.from || '1945', w: 92 }, { f: 'Bis', v: o.to || '2025', w: 92 }, { chip: o.unit || 'Jahr', caret: true }, { chip: o.scale || 'Gleichmäßig', caret: true }, '|', { t: 'Ereignis', i: 'plus' }, { t: 'Zeitraum', i: 'plus' }, '|', { i: 'tag' }, { i: 'presentation' }, { i: 'dots-three' }];
const eventCtx = (e, o = {}) => [{ f: 'Datum', v: o.date || fmt(e.d), i: 'calendar-blank', w: 164, focus: o.f }, { chip: o.kind || 'Großes Ereignis', caret: true }, { chip: CATS[e.cat].n, caret: true }, '|', { i: 'image', on: o.img }, { i: e.i || 'star' }, { i: 'link-simple' }, { i: 'chat-circle' }, { i: 'dots-three' }];

function cPage(v) {
	let h = '';
	if (v === 'C0') {
		h += sec('Heute im Code (Bild 07 und 10)', `<div class="shots"><figure><img src="screenshots/heute/07-zeitstrahl-voll.png" width="1440" height="900" alt="Zeitstrahl Die Wende 1989/90 mit gelben Karten und grünen Bändern"><figcaption>07 · Bänder verdecken die Achse</figcaption></figure><figure><img src="screenshots/heute/10-zeitstrahl-log.png" width="1440" height="900" alt="Logarithmischer Zeitstrahl mit grauer Fläche Zukunft"><figcaption>10 · logarithmisch</figcaption></figure><figure><img src="screenshots/heute/09-zeitstrahl-kontextmenue.png" width="1440" height="900" alt="Rechtsklick-Menü auf der Linie"><figcaption>09 · nur per Rechtsklick</figcaption></figure></div>`);
		h += sec('Nachgezeichnet mit dem Beispiel aus §7', `<div class="tiles">${tile(fit(chronFn('C0'), { w: 1360, top: 0 }), 'full', 'C0 · „Deutsche Geschichte nach 1945“ so, wie Knorke es heute zeichnen würde: Kriegsende und Grundgesetz, Mauerfall und Wiedervereinigung überdecken sich.')}</div>`);
		return h;
	}
	h += sec('Das Beispiel aus §7', `<div class="tiles">${tile(fit(chronFn(v), { w: v === 'C3' ? 660 : 1360 }), v === 'C3' ? 'half' : 'full', v === 'C3' ? 'C3 · 560 breit auf dem Board' : `${v} · „Deutsche Geschichte nach 1945“, Einheit Jahr, 8 Ereignisse, 3 Zeiträume, 3 Kategorien.`)}${v === 'C3' ? tile(fit(chronFn('C0'), { w: 660, top: 0 }), 'half', 'Zum Vergleich: C0 heute') : ''}</div>`);
	if (v !== 'C3') h += sec('Zum Vergleich', `<div class="tiles">${tile(fit(chronFn('C0'), { w: 900, top: 0 }), 'wide', 'C0 heute, gleiche Daten')}</div>`);
	if (v === 'C1') {
		/* Ausgewählt + Logarithmisch + Dicht */
		const L = chronLayoutH(MC, CHR), p = L.pl.find(q => q.e.t === 'Mauerfall');
		const fn = c => { const r = drawC1(c, CHR, { sel: 'Mauerfall' }); return r; };
		const spec = crop(fn, { w: 900, h: 560, z: .9, fx: p.x + p.w / 2 + 120, fy: p.y + p.h / 2 + 20 });
		spec.draw = both(fn, screen(c => { const [sx, sy] = toScr(spec, p.x, p.y); ctxbar(c, Math.max(12, sx - 160), sy - 72, eventCtx(p.e, { img: true })); }));
		h += sec('Ein Ereignis ist ausgewählt', `<div class="tiles">${tile(spec, 'wide', 'Datum als Feld mit Datumswähler, Art (Punkt, Karte, Bildkarte, groß), Kategorie, Bild, Symbol, Link (C-i).')}${tile(fit(c => { evKinds(c); return { W: 420, H: 330 }; }, { w: 440, top: 0 }), 'narrow', 'Die vier Arten (C-a) am selben Datum')}</div>`);
		h += sec('Logarithmisch: Erdgeschichte', `<div class="tiles">${tile(fit(drawLog, { w: 1360 }), 'full', 'Jede Stufe ist zehnmal so weit zurück. Die Stufen tragen echte Namen („10 000“) statt Hochzahlen; „Heute“ ist markiert, die Zukunft getönt und gestrichelt.')}</div>`);
	}
	h += sec('Zoom', `<div class="tiles">${tile(fit(chronFn(v, { flat: true }), { w: 440, z: .1, label: 'Zoom 10 % · nur Flächen' }), 'third', v === 'C2' ? 'Spuren als farbige Linien, Epochen als Flächen, Ereignisse als Punkte.' : 'Linie, Epochen als Farbflächen, Ereignisse als Punkte. Kein Text.')}${v === 'C1' ? tile(fit(c => drawCompact(c, CHR, { ppy: 16, step: 20 }), { w: 440, z: .25 }), 'third', 'Unter 40 % werden Karten zu Punkten, nahe Punkte zu einer Zahl (siehe A6). Epochen und Jahre bleiben.') : tile(fit(chronFn(v), { w: 440, z: .25 }), 'third', 'Karten, Bilder und Epochen tragen; Titel unter 7 px fallen weg.')}${tile(crop(chronFn(v), cropAt(v)), 'third', 'Stiele, Ringe und Linie bleiben fein; Bilder werden scharf, weil das Original geladen wird.')}</div>`);
	return h;
}
function cropAt(v) { if (v === 'C3') return { w: 440, h: 300, z: 2, fx: 190, fy: 200 }; const L = v === 'C1' ? chronLayoutH(MC, CHR) : null; return v === 'C1' ? { w: 440, h: 300, z: 2, fx: L.xOf(1961.6) + 40, fy: L.lineY - 60 } : { w: 440, h: 300, z: 2, fx: 150 + 40 + 24.5 * 16 + 60, fy: 120 }; }
/* Die vier Arten nebeneinander (C-a) */
function evKinds(c) {
	const base = { d: D(1989, 11, 9), cat: 'politik', i: 'wall' }, ly = 300;
	frame(c, { x: 0, y: 0, w: 420, h: 330, title: 'Arten' });
	const items = [{ ...base, t: 'Mauerfall', k: 'point' }, { ...base, t: 'Mauerfall', k: 'card' }];
	txt(c, 'Punkt', 16, 24, 12, { wt: 700, color: MUTED }); evCard(c, { e: items[0], x: 16, y: 40, w: 120, h: 38 });
	txt(c, 'Karte', 16, 104, 12, { wt: 700, color: MUTED }); evCard(c, { e: items[1], x: 16, y: 118, w: 184, h: 78 });
	txt(c, 'Bildkarte · großes Ereignis', 220, 24, 12, { wt: 700, color: MUTED }); evCard(c, { e: { ...base, t: 'Mauerfall', k: 'image', img: 'mauer' }, x: 220, y: 40, w: 184, h: Math.round(184 * IMGR.mauer) + 58 });
	txt(c, 'Großes Ereignis: helle Fläche der Kategorie, Titel 22 fett, Punkt 9', 16, 232, 12, { color: MUTED }); evCard(c, { e: { ...base, t: 'Mauerfall', k: 'big' }, x: 16, y: 246, w: 388, h: 72 });
	void ly;
}
const sec = (t, body, id) => `<section class="sec"${id ? ` data-od-id="${id}"` : ''}><h3>${t}</h3>${body}</section>`;
const proCon = V => V.pro ? `<div class="pc"><div><h4>Für</h4><ul>${V.pro.map(x => `<li>${x}</li>`).join('')}</ul></div><div><h4>Wider</h4><ul>${V.con.map(x => `<li>${x}</li>`).join('')}</ul></div></div>` : '';
/* Übersicht: alle Varianten nebeneinander, Z0/C0 immer dabei */
function overviewZ() { return `<div class="tiles">${['Z0', 'Z1', 'Z2', 'Z3'].map(v => tile(fit(planFn(v), { w: 670, top: v === 'Z0' ? 0 : 40 }), 'half', `<a href="#${v}" data-go="${v}"><b>${v}</b></a> · ${ZV[v].name}`)).join('')}</div>`; }
function overviewC() { return `<div class="tiles">${['C0', 'C1', 'C2'].map(v => tile(fit(chronFn(v), { w: 670, top: v === 'C0' ? 0 : 40 }), 'half', `<a href="#${v}" data-go="${v}"><b>${v}</b></a> · ${CV[v].name}`)).join('')}${tile(fit(chronFn('C3'), { w: 670, maxH: 560 }), 'half', '<a href="#C3" data-go="C3"><b>C3</b></a> · Senkrecht erzählt')}</div>`; }
Object.assign(window, { IMGR, MC, TILES, resetTiles, tile, fit, crop, screen, both, toScr, ZV, CV, PLAN, CHR, planFn, chronFn, barCtx, planCtx, chronCtx, eventCtx, selBar, zPage, cPage, sec, proCon, overviewZ, overviewC });
