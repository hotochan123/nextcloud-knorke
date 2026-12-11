/* Runde 6b · Seiten: Teil D (dichter Zeitstrahl), Teil R (Rand des Projektplans), E (Empfehlung). Links wie #D2, #R1. */
const VD = {
	D0: { name: 'Heute', desc: 'So zeichnet Knorke den Zeitstrahl am 07.12.2026: Karten stapeln sich in Etagen, Stiele laufen durch fremde Karten, bei mittlerem Zoom bleiben leere Kästen, eingepasst ist es ein Strich mit Pünktchen. Die Bilder sind echte Aufnahmen.' },
	D1: { name: 'Fächer', short: 'Alles bleibt sichtbar. Wo es eng wird, rücken die Karten zur Seite.', desc: 'Die Linie bleibt maßstabsgetreu. Wo es eng wird, stehen die Karten in genau einer Reihe über und einer unter der Linie nebeneinander, dort schmaler als sonst (nur Datum und Titel). Schräge Stiele führen zum Punkt. Weil alle Karten einer Reihe auf gleicher Höhe enden, kreuzen sich die Stiele nie.', pro: ['Alles ist sofort zu sehen, ohne Klick.', 'Die Linie bleibt maßstabsgetreu.', 'Der Frame bleibt flach: nie mehr als eine Kartenreihe oben und unten.'], con: ['Karten rutschen weit von ihrem Punkt weg, die Stiele werden lang und flach. Bei „Herbst 1989“ ragen die Karten links und rechts über die Linie hinaus.', 'Auf der Linie bleiben die Punkte eng; sie werden zu schmalen Strichen („Kamm“).', 'Der Frame wird breiter als die Linie.'] },
	D2: { name: 'Gruppe', short: 'Viel auf engem Raum wird eine Sammelkarte, ein Klick klappt sie auf.', desc: 'Ab 4 Ereignissen auf engem Raum fasst eine Sammelkarte sie zusammen, zum Beispiel „Mai 1989 – Okt. 1990 · 9 Ereignisse“ mit den ersten drei Titeln. Große Ereignisse und Bildkarten bleiben einzeln sichtbar. Auf der Linie zeigt eine weiße Klammer, welchen Zeitraum die Gruppe umfasst. Ein Klick öffnet eine Lupe über der Leinwand, darin stehen alle Karten nebeneinander.', pro: ['Am ruhigsten und am flachsten.', 'Die Zahl sagt sofort: Hier ist viel passiert.', 'Große Momente wie der Mauerfall bleiben trotzdem sichtbar.'], con: ['Nicht alles ist ohne Klick zu sehen.', 'Bearbeiten in der Gruppe braucht einen Schritt mehr (Lupe öffnen).', 'Ein neuer Begriff: „Gruppe“.'] },
	D3: { name: 'Lupe auf der Linie', short: 'Dichte Abschnitte werden auf der Linie gedehnt, sichtbar markiert.', desc: 'Dichte Abschnitte werden auf der Linie 2- bis 8-fach gedehnt. Man sieht das an einem grauen Streifen über die ganze Höhe, an einer gestrichelten Grenze mit „//“ oben (Linie und Epoche bleiben frei) und an einer feineren Achse (Monate statt Jahre, Wochen statt Monate). In der Lupe stehen die Karten wieder nah an ihrem Punkt; was dann noch eng ist, rückt wie im Fächer etwas zur Seite.', pro: ['Alles ist sichtbar, Karten stehen nah an ihrem Punkt, Stiele sind kurz.', 'Die feinere Achse in der Lupe macht genaues Anlegen leicht (Tag statt „irgendwo 1989“).', 'Auch eingepasst sieht man, wo die Lupen sind.'], con: ['In der Lupe stimmt der Maßstab nicht mit dem Rest überein (aber markiert).', 'Der Frame wird breiter (Deutsche Geschichte: +800).', 'Kommen Ereignisse dazu, kann sich die Lupe ändern: Der Abschnitt wird etwas breiter.'] },
};
const VR = {
	R0: { name: 'Heute', desc: 'Ein Balken lässt sich über jeden Rand hinaus ziehen. Draußen losgelassen wird er eine gewöhnliche Form ohne Daten, seine Abhängigkeit ein gewöhnlicher Verbinder. Die Plakette zeigt dabei weiter Daten, und der Balken legt sich unbemerkt über einen anderen.' },
	R1: { name: 'Anschlag', short: 'Der Plan ist eine Kiste: am Rand ist Schluss.', desc: 'Der Plan hat feste Wände. Ein Balken stoppt am Anfang, am Ende und in der letzten Zeile; der Zeiger darf weiter, der Balken nicht. Die Plakette sagt dann „Planende“ oder „Planbeginn“. Liegt er auf einem anderen Balken, warnt eine koralle Plakette, und nach dem Loslassen bleibt ein Warnzeichen. Länger, früher oder eine neue Zeile gibt es nur bewusst: am Rand des Plans ziehen, „+ Zeile“ oder Einstellungen.', pro: ['Am einfachsten zu verstehen: Nichts passiert nebenbei.', 'Der Plan ändert nie unbemerkt seine Größe.', 'Zeilen bleiben gleich hoch, wie in Runde 6 entschieden.'], con: ['Wer den Plan verlängern will, muss erst loslassen und den Rand ziehen.', 'Überschneidung wird nur gewarnt, ein Balken verdeckt den anderen halb.'] },
	R2: { name: 'Plan wächst mit', short: 'Über den Rand ziehen macht den Plan größer.', desc: 'Über das Ende hinaus kommt sofort eine Woche dazu, vor den Anfang ebenso, unter die letzte Zeile eine neue Zeile. Alles ist getönt, solange man zieht, und verschwindet wieder, wenn man zurückzieht. Liegt der Balken auf einem anderen, bekommt die Zeile eine zweite Bahn und wird höher. Nach dem Loslassen bestätigt ein Hinweis mit „Rückgängig“.', pro: ['Am flüssigsten: ein Zug, fertig.', 'Passt zum Zeitstrahl, der laut Runde 6 nach beiden Seiten wächst.', 'Nichts liegt übereinander.'], con: ['Der Plan kann versehentlich wachsen; man merkt es erst am Hinweis.', 'Eine Zeile mit zweiter Bahn ist höher als die anderen (Ausnahme zu Runde 6).'] },
	R3: { name: 'Angebot am Rand', short: 'Am Rand erscheint eine Fläche; nur wer darauf loslässt, vergrößert den Plan.', desc: 'Der Balken stoppt am Rand wie in R1. Gleichzeitig erscheint dort eine gestrichelte Fläche: rechts „1 Woche anhängen“, links über der Kopfspalte „Davor“, unten „Neue Zeile: hier ablegen“. Wer auf der Fläche loslässt, vergrößert den Plan wie in R2; wer daneben loslässt, nicht. Überschneidung: zweite Bahn wie in R2.', pro: ['Kein versehentliches Wachsen, trotzdem ohne Umweg.', 'Die Fläche erklärt sich selbst, die Plakette nennt die Folge.', 'Dasselbe Muster für Balken, Meilensteine und Ereignisse.'], con: ['Ein Ziel mehr auf dem Bildschirm, nur während des Ziehens.', 'Wie R2: Eine Zeile mit zweiter Bahn ist höher.'] },
};

/* ── Hilfen ── */
const shot = (f, alt, cap, cls = 'narrow') => `<figure class="tile ${cls}" data-od-id="shot-${f.slice(0, 3)}"><a href="screenshots/heute/${f}"><img src="screenshots/heute/${f}" width="1440" height="900" alt="${alt}" loading="lazy"></a><figcaption>${cap}</figcaption></figure>`;
const SHOT = { 100: ['14-zeitstrahl-dicht-100.png', 'Bild 14 · 100 %'], 70: ['13-zeitstrahl-dicht-70.png', 'Bild 13 · 70 %'], 45: ['12-zeitstrahl-dicht-45.png', 'Bild 12 · 45 %'], 30: ['11-zeitstrahl-dicht-30.png', 'Bild 11 · 30 %'], fit: ['10-zeitstrahl-80jahre-ganz.png', 'Bild 10 · eingepasst (21 %)'], hb100: ['17-zeitstrahl-herbst89-100.png', 'Bild 17 · 100 %'], hbfit: ['16-zeitstrahl-herbst89-ganz.png', 'Bild 16 · eingepasst (43 %)'] };
const SIT = { 100: 'Deutsche Geschichte · 100 %', 70: 'Deutsche Geschichte · 70 %', 45: 'Deutsche Geschichte · 45 %', 30: 'Deutsche Geschichte · 30 %', fit: 'Deutsche Geschichte · eingepasst', hb100: 'Herbst 1989 · 100 %', hbfit: 'Herbst 1989 · eingepasst' };
const LAY = {}; const lay = (CH, v) => LAY[CH.title + v] || (LAY[CH.title + v] = layCard(CH, v));
const H0 = { DG: 1430, HB: 1430 };
/* Kachel für eine Situation; w = Kachelbreite */
function sitSpec(v, key, w, hMax = 560) {
	const CH = key.startsWith('hb') ? HB : DG, L = lay(CH, v), fn = c => drawD(c, CH, v, { L });
	if (key === 'fit' || key === 'hbfit') { const z = Math.min(1, (w - 40) / L.W, (hMax - 70) / (L.H + 40)); return { w, h: Math.ceil((L.H + 40) * z + 56), z, ox: (w - L.W * z) / 2, oy: 28 + 40 * z, draw: fn, label: `eingepasst · Zoom ${Math.round(z * 100)} %` }; }
	const z = key === 'hb100' ? 1 : +key / 100, fx = key === 'hb100' ? L.W / 2 : L.sc.X(D(1990, 1, 1)), h = Math.min(hMax, Math.ceil((L.H + 40) * z + 60));
	return crop(fn, { w, h, z, fx, fy: (L.H - 40) / 2 });
}
const hTxt = (v, CH) => `Frame ${Math.round(lay(CH, v).W)} × ${Math.round(lay(CH, v).H)}`;
function sitCap(v, key) {
	const CH = key.startsWith('hb') ? HB : DG, L = lay(CH, v), m = key === 'fit' ? 'over' : key === 'hbfit' ? 'card' : modeOf(key === 'hb100' ? 1 : +key / 100);
	const what = { card: 'Karten', label: 'Etiketten in Bildschirmgröße (Titel 12, Datum 11)', over: 'Übersicht: Dichtestreifen je Jahr, Epochen, große Ereignisse' }[m];
	return `${what}. ${hTxt(v, CH)} (heute ${H0.DG} hoch).`;
}

/* ── Liste beim Überfahren (D-g): Bildschirmgröße ── */
function popList(c, x, y, CH, evs, hi, title) {
	const k = 1 / c.Z, w = 300 * k, rh = 30 * k, h = (44 + evs.length * 30 + 8) * k;
	c.save(); c.shadowColor = 'rgba(0,0,0,.18)'; c.shadowBlur = 14 * c.DPR; c.shadowOffsetY = 3 * c.DPR; rr(c, x, y, w, h, 12 * k); c.fillStyle = WHITE; c.fill(); c.restore();
	txt(c, title, x + 14 * k, y + 22 * k, 13 * k, { wt: 700, always: true, maxW: w - 28 * k });
	evs.forEach((e, i) => { const yy = y + (44 + i * 30) * k; if (i === hi) { rr(c, x + 6 * k, yy, w - 12 * k, rh, 8 * k); c.fillStyle = '#e3eff6'; c.fill(); } c.beginPath(); c.arc(x + 20 * k, yy + rh / 2, 5 * k, 0, 7); c.fillStyle = PAL[CATS[e.cat].col][1]; c.fill(); txt(c, e.t, x + 34 * k, yy + rh / 2, 13 * k, { always: true, wt: i === hi ? 700 : 400, maxW: 170 * k }); txt(c, evDate(CH, e.d).replace(/ \d{4}$/, ''), x + w - 14 * k, yy + rh / 2, 12 * k, { color: MUTED, align: 'right', always: true }); });
	return { w, h };
}
/* Lupe als Fenster über der Leinwand (D2): Bildschirmkoordinaten */
function lupeWin(c, x, y, W, H, CH, g, o = {}) {
	island(c, x, y, W, H, 16); txt(c, `${spanTxt(CH, g.a, g.b, true)} · ${g.all.length + (o.add ? 1 : 0)} Ereignisse`, x + 20, y + 26, 16, { wt: 700, always: true });
	txt(c, 'Esc schließt', x + W - 64, y + 26, 12, { color: MUTED, align: 'right', always: true }); icon(c, 'x', x + W - 40, y + 16, 20, INK);
	const a = CH.unit === 'year' ? D(yr(g.a), DT(g.a).getUTCMonth() + 1, 1) - 20 : g.a - 4, b = g.b + (CH.unit === 'year' ? 40 : 4);
	const sub = { title: '', unit: CH.unit, a, b0: b, events: [...g.all, ...(o.add ? [o.add] : [])], periods: [] };
	const L = layCard(sub, 'D1', { a, b, ppd: 760 / (b - a) }), s = Math.min(1, (W - 32) / L.W, (H - 60) / L.H);
	c.save(); c.translate(x + (W - L.W * s) / 2, y + 44); c.scale(s, s); const z0 = c.Z; c.Z = s; drawD(c, sub, 'D1', { L, bare: true, mode: 'card', sel: o.sel, draft: o.add && o.typed != null ? o.add : null, typed: o.typed }); c.Z = z0; c.restore();
	return { L, s };
}

/* ── Bildfolge: dichte Stelle sehen → hineinsehen → wählen → zu ── */
function flowOpen(v) {
	const S = [], W = 1360, CH = DG, L = lay(CH, v), mont = 'Montagsdemo Leipzig';
	const g = (L.groups || [])[0], cl = L.cl.find(q => q.some(e => e.t === mont)), x90 = L.sc.X(D(1990, 1, 1));
	if (v === 'D2') {
		const it = L.items.find(i => i.k === 'group'), fy = (L.H - 40) / 2;
		S.push({ spec: crop(c => drawD(c, CH, v, { L, after: cc => pointer(cc, it.x + 150, it.y + it.h - 18) }), { w: W, h: 560, z: 1, fx: x90, fy }), cap: '<b>Die dichte Stelle:</b> eine Sammelkarte „9 Ereignisse“ mit den ersten drei Titeln, daneben Mauerfall und Deutsche Einheit als eigene Karten. Klick auf „aufklappen“.' });
		const win = (o) => { const sp = crop(c => drawD(c, CH, v, { L, openGroup: g.a, selGroup: g.a }), { w: W, h: 560, z: 1, fx: x90, fy }); sp.draw = both(sp.draw, screen(c => { c.fillStyle = 'rgba(25,27,29,.12)'; c.fillRect(0, 0, W, 560); const r = lupeWin(c, 90, 40, 1180, 470, CH, g, o); if (o.sel) { ctxbar(c, 300, 6, eventCtx(CH.events.find(e => e.t === o.sel), { kind: 'Karte' })); } void r; })); return sp; };
		S.push({ spec: win({}), cap: '<b>Aufgeklappt:</b> Eine Lupe legt sich über die Leinwand. Darin stehen alle 11 Ereignisse dieses Abschnitts nebeneinander, mit eigener Monatsachse. Auf der Linie ist die Klammer blau.' });
		S.push({ spec: win({ sel: mont }), cap: '<b>Ein Ereignis wählen:</b> Klick auf „Montagsdemo Leipzig“. Die Kontextleiste ist dieselbe wie auf der Leinwand; Datum ändern oder ziehen geht auch in der Lupe.' });
		S.push({ spec: crop(c => drawD(c, CH, v, { L }), { w: W, h: 560, z: 1, fx: x90, fy }), cap: '<b>Wieder zu:</b> Esc, ✕ oder Klick daneben. Die Sammelkarte steht wie vorher. Ob sie offen ist, gilt nur für mich und wird nicht gespeichert.' });
		return S;
	}
	/* D1 und D3: Übersicht → Liste beim Überfahren → Sprung zum Ereignis → zurück */
	const z0 = .3, LO = layCard(CH, v), evs = cl, anchor = (c, items) => { if (v === 'D3') { const l = LO.sc.lens[0]; return { x: (LO.sc.X(l.a) + LO.sc.X(l.b)) / 2, y: LO.H - 12 / c.Z }; } const ch = items.find(i => i.k === 'chip' && i.cl && i.cl[0] === cl[0]); return { x: ch.x + ch.w / 2, y: ch.y + ch.h }; };
	const fx = LO.sc.X(D(1990, 1, 1)), fy = (LO.H - 40) / 2;
	S.push({ spec: crop(c => drawD(c, CH, v, { L: LO, after: (cc, L2, items) => { const p = anchor(cc, items); pointer(cc, p.x + 10 / cc.Z, p.y - 4 / cc.Z); } }), { w: W, h: 420, z: z0, fx, fy }), cap: v === 'D3' ? '<b>Bei 30 %:</b> Der graue Streifen zeigt die Lupe 1989–1990, darüber der Dichtestreifen. Den Streifen überfahren.' : '<b>Bei 30 %:</b> Über dem Dichtestreifen steht „1989–1990 · 11 Ereignisse“. Das Schild überfahren.' });
	S.push({ spec: crop(c => drawD(c, CH, v, { L: LO, chipOn: true, after: (cc, L2, items) => { const p = anchor(cc, items); const k = 1 / cc.Z; const r = popList(cc, p.x - 150 * k, v === 'D3' ? 6 * k : p.y + 6 * k, CH, evs, 2, `${spanTxt(CH, evs[0].d, evs[evs.length - 1].d)} · ${evs.length} Ereignisse`); void r; pointer(cc, p.x - 40 * k, (v === 'D3' ? 6 * k : p.y + 6 * k) + (44 + 2 * 30 + 15) * k); } }), { w: W, h: 420, z: z0, fx, fy: fy - 60 }), cap: '<b>Liste beim Überfahren:</b> alle Titel mit Datum und Farbe, ohne zu zoomen. Auf dem Tablet reicht ein Tipp.' });
	{ const LL = lay(CH, v), it = LL.items.find(i => i.e && i.e.t === mont), sp = crop(c => drawD(c, CH, v, { L: LL, sel: mont, hl: mont }), { w: W, h: 560, z: 1, fx: it.x + it.w / 2 + 200, fy: (LL.H - 40) / 2 }); sp.draw = both(sp.draw, screen(c => { ctxbar(c, 24, 8, eventCtx(it.e, { kind: 'Karte' })); pillBtn(c, W - 24, 14, 'Zurück zur Übersicht', { i: 'arrow-left', align: 'center' }); }));
		S.push({ spec: sp, cap: '<b>Klick auf „Montagsdemo Leipzig“:</b> Die Ansicht fährt auf 100 % zur Karte, sie ist gewählt, Stiel und Punkt sind blau. Oben rechts geht es zurück.' }); }
	S.push({ spec: crop(c => drawD(c, CH, v, { L: LO, after: (cc, L2, items) => { const p = anchor(cc, items), k = 1 / cc.Z; plakette(cc, p.x, v === 'D3' ? 60 * k : p.y - 30 * k, 'Montagsdemo Leipzig · 9. Okt. 1989'); } }), { w: W, h: 420, z: z0, fx, fy }), cap: '<b>Zurück:</b> Esc oder „Zurück zur Übersicht“ stellt Zoom und Ausschnitt wieder her. Die Plakette erinnert kurz, was zuletzt gewählt war.' });
	return S;
}
/* ── Bildfolge: neues Ereignis mitten in die dichte Stelle ── */
function flowInsert(v) {
	const S = [], W = 1360, CH = DG, d = D(1989, 11, 7), add = { t: 'Regierung tritt zurück', d, cat: 'politik', k: 'card', i: 'bank' };
	const L0 = lay(CH, v), x = L0.sc.X(d), fy = (L0.H - 40) / 2, plak = v === 'D2' ? '7. Nov. 1989 · in der Gruppe 1989–1990' : '7. Nov. 1989';
	S.push({ spec: crop(c => drawD(c, CH, v, { L: L0, after: (cc, L) => { plusBtn(cc, x, L.lineY); plakette(cc, x, L.lineY - 18, plak); pointer(cc, x + 6, L.lineY + 6); } }), { w: W, h: 560, z: 1, fx: x + 80, fy }), cap: v === 'D3' ? '<b>Linie überfahren:</b> In der Lupe ist ein Tag 13 px breit, das „+“ trifft den 7. November genau.' : '<b>Linie überfahren:</b> „+“ und Datum wie in Runde 6. Auf der Jahreslinie ist ein Tag hier nur 0,2 px breit; das Datum stimmt erst im Feld.' });
	if (v === 'D2') {
		const g = L0.groups[0], sp = crop(c => drawD(c, CH, v, { L: L0, openGroup: g.a }), { w: W, h: 560, z: 1, fx: x + 80, fy });
		sp.draw = both(sp.draw, screen(c => { c.fillStyle = 'rgba(25,27,29,.12)'; c.fillRect(0, 0, W, 560); lupeWin(c, 90, 40, 1180, 470, CH, g, { add, typed: 'Regierung tritt zur' }); }));
		S.push({ spec: sp, cap: '<b>Klick:</b> Weil die Stelle in einer Gruppe liegt, öffnet sich die Lupe gleich mit der neuen Karte am richtigen Platz. Der Name ist zum Tippen bereit.' });
		const L1 = layCard({ ...CH, events: [...CH.events, add] }, v), sp3 = crop(c => drawD(c, { ...CH, events: [...CH.events, add] }, v, { L: L1, selGroup: L1.groups[0].a }), { w: W, h: 560, z: 1, fx: x + 80, fy });
		sp3.draw = both(sp3.draw, screen(c => toast(c, W / 2, 500, '„Regierung tritt zurück“ liegt jetzt in der Gruppe 1989–1990')));
		S.push({ spec: sp3, cap: '<b>Enter:</b> Die Lupe schließt, die Sammelkarte zählt jetzt 10. Die anderen Karten bleiben, wo sie waren.' });
		return S;
	}
	const CH1 = { ...CH, events: [...CH.events, add] }, L1 = layCard(CH, v, { add });
	const moved = L1.items.filter(i => i.e && i.e !== add).map(i => ({ i, o: L0.items.find(q => q.e === i.e) })).filter(p => p.o && Math.abs(p.o.x - p.i.x) > 8).slice(0, 6);
	S.push({ spec: crop(c => drawD(c, CH, v, { L: L1, add, draft: add, typed: 'Regierung tritt zur', mode: 'card', after: (cc) => moved.forEach(p => { const y = p.i.side === 'up' ? p.i.y - 10 : p.i.y + p.i.h + 10; trail(cc, [p.o.x + p.o.w / 2, y], [p.i.x + p.i.w / 2, y]); }) }), { w: W, h: 560, z: 1, fx: x + 80, fy: (L1.H - 40) / 2 }), cap: `<b>Klick:</b> Die neue Karte stellt sich in die Reihe ${L1.items.find(i => i.e === add).side === 'up' ? 'über' : 'unter'} der Linie, die Nachbarn rücken zur Seite (blaue Spuren). ${moved.length} Karten bewegen sich, keine wechselt die Seite der Linie.` });
	S.push({ spec: crop(c => drawD(c, CH1, v, { L: layCard(CH1, v), sel: add.t }), { w: W, h: 560, z: 1, fx: x + 80, fy: (L1.H - 40) / 2 }), cap: `<b>Enter:</b> fertig. ${v === 'D3' ? 'Die Lupe bleibt ' + layCard(CH1, v).sc.lens[0].k + '-fach; sie würde erst breiter, wenn die Reihen nicht mehr reichen.' : 'Die Höhe des Frames ändert sich nicht.'}` });
	return S;
}

/* ── Telefon (390 × 844, senkrecht nach Runde 6) ── */
function phoneD(v, open) {
	const CH = DG, ev = CH.events.filter(e => e.d >= D(1986, 1, 1) && e.d < D(1992, 1, 1)), L = lay(CH, v === 'D0' ? 'D1' : v), cl = new Set(L.cl.flat()), g = L.groups[0];
	return { w: 390, h: 844, z: 1, ox: 0, oy: 0, label: '', draw: c => {
		c.fillStyle = WHITE; c.fillRect(0, 0, 390, 844);
		const lx = 84, cw = 390 - lx - 40; let y, lastY, lensTop, lensBot, groupDone;
		const lens = v === 'D3', run = () => { y = 130; lastY = null; lensTop = null; lensBot = null; groupDone = false; body(); };
		c.fillStyle = LINE; c.fillRect(lx - 2, 110, 4, 760);
		const yearLab = (e, yy) => { const t = lens && cl.has(e) ? MON_S[DT(e.d).getUTCMonth()] : String(yr(e.d)); if (t !== lastY) { txt(c, t, lx - 30, yy, lens && cl.has(e) ? 13 : 15, { wt: 700, align: 'right', always: true, color: lens && cl.has(e) ? MUTED : INK }); lastY = t; } };
		const dot = (e, yy, r = 7) => { c.beginPath(); c.arc(lx, yy, r, 0, 7); c.fillStyle = WHITE; c.fill(); c.strokeStyle = PAL[CATS[e.cat].col][1]; c.lineWidth = 3; c.stroke(); };
		const body = () => ev.forEach(e => {
			if (y > 860) return;
			if (v === 'D2' && g && g.mem.includes(e)) {
				if (groupDone) return; groupDone = true;
				if (!open) { const h = 168; rr(c, lx + 24, y, cw, h, 12); c.fillStyle = WHITE; c.fill(); c.strokeStyle = rgba(INK, .3); c.lineWidth = 1; c.stroke(); txt(c, '1989–1990', lx - 30, y + 20, 15, { wt: 700, align: 'right', always: true }); lastY = '1990';
					c.fillStyle = WHITE; c.fillRect(lx - 9, y + 12, 18, h - 24); c.strokeStyle = INK; c.lineWidth = 1.5; rr(c, lx - 9, y + 12, 18, h - 24, 9); c.stroke();
					icon(c, 'cards', lx + 38, y + 12, 18); txt(c, `${g.mem.length} Ereignisse`, lx + 64, y + 22, 16, { wt: 700, always: true });
					g.mem.slice(0, 3).forEach((m, i) => { c.beginPath(); c.arc(lx + 44, y + 52 + i * 24, 4, 0, 7); c.fillStyle = PAL[CATS[m.cat].col][1]; c.fill(); txt(c, m.t, lx + 56, y + 52 + i * 24, 14, { always: true, maxW: cw - 44 }); });
					rr(c, lx + 36, y + h - 54, cw - 24, 44, 22); c.fillStyle = '#ededeb'; c.fill(); txt(c, `Alle ${g.mem.length} zeigen`, lx + 24 + cw / 2, y + h - 32, 14, { wt: 700, align: 'center', always: true }); icon(c, 'caret-down', lx + cw - 10, y + h - 40, 16);
					y += h + 18; return; }
				txt(c, `${g.mem.length} Ereignisse`, lx + 24, y + 12, 13, { wt: 700, color: MUTED, always: true }); txt(c, 'Zuklappen', 370, y + 12, 13, { wt: 700, color: SEL, align: 'right', always: true }); y += 34;
				g.mem.forEach(m => { yearLab(m, y + 14); dot(m, y + 14, 6); txt(c, m.t, lx + 24, y + 10, 15, { wt: 700, always: true, maxW: cw }); txt(c, fmt(m.d), lx + 24, y + 29, 13, { color: MUTED, always: true }); y += 48; });
				y += 8; return;
			}
			yearLab(e, y + 18);
			if (v !== 'D0' && cl.has(e) && e.k !== 'big' && e.k !== 'image') { if (lens && lensTop == null) lensTop = y - 8; dot(e, y + 14, 6); txt(c, e.t, lx + 24, y + 10, 15, { wt: 700, always: true, maxW: cw }); txt(c, fmt(e.d), lx + 24, y + 29, 13, { color: MUTED, always: true }); y += 48; lensBot = y; return; }
			dot(e, y + 18, e.k === 'big' || e.k === 'image' ? 9 : 7);
			const ih = e.img ? Math.round(cw * IMGR[e.img]) : 0, h = ih + (e.k === 'big' ? 86 : 72);
			evCard(c, { e: { ...e, k: e.k === 'image' ? 'image' : e.k }, x: lx + 24, y, w: cw, h }, {}); y += h + 18; if (lens && cl.has(e)) lensBot = y;
		});
		if (lens) { c.save(); c.globalAlpha = 0; run(); c.restore(); }
		if (lens && lensTop != null) { c.fillStyle = rgba(PAL.grau[0], .55); c.fillRect(0, lensTop, 390, lensBot - lensTop); c.fillStyle = LINE; c.fillRect(lx - 2, lensTop, 4, lensBot - lensTop); }
		run();
		if (lens && lensTop != null) { c.save(); c.translate(16, lensBot - 8); c.rotate(-Math.PI / 2); txt(c, 'Lupe · Monate', 0, 0, 12, { wt: 700, color: MUTED, always: true }); c.restore(); }
		c.fillStyle = WHITE; c.fillRect(0, 0, 390, 104); c.fillStyle = HAIR; c.fillRect(0, 104, 390, 1);
		txt(c, '9:41', 24, 22, 14, { wt: 700, always: true }); icon(c, 'arrow-left', 16, 48, 24); txt(c, CH.title, 52, 60, 16, { wt: 700, always: true, maxW: 300 });
		rr(c, 52, 76, 108, 22, 11); c.fillStyle = '#ededeb'; c.fill(); icon(c, 'eye', 60, 80, 14, INK); txt(c, 'Nur ansehen', 80, 87, 12, { always: true }); txt(c, '40 Ereignisse · 1945–2020', 172, 87, 12, { color: MUTED, always: true });
		island(c, 95, 772, 200, 52, 26); rr(c, 99, 776, 96, 44, 22); c.fillStyle = SEL; c.fill(); txt(c, 'Liste', 147, 798, 14, { wt: 700, color: WHITE, align: 'center', always: true }); txt(c, 'Linie', 243, 798, 14, { align: 'center', always: true });
	} };
}


/* Anker der Ereignisse: drei Formen nebeneinander, gleicher Ausschnitt */
const ANK = { mid: ['A0', 'Kreis mittig (Runde 6, heute)', 'Weißer Kreis r 7 mit Ring 3 mitten auf der Linie. Auf einer Epoche stanzt er ein Loch von gut 20 px in das Band; liegen Ereignisse dicht, ist vom Band kaum noch etwas zu sehen.'], edge: ['A1', 'Punkt auf der Kante (Empfehlung)', 'Gefüllter Punkt r 4,5 in Kategoriefarbe, Mitte genau auf der Kante zur Karte hin, weißer Rand 1,5. Der Stiel endet dort. Das Band bleibt durchgehend, Name und Farbe der Epoche bleiben lesbar.'], notch: ['A2', 'Kerbe', 'Ein 2 breiter Strich in Kategoriefarbe quer durch Linie bzw. Epoche, 4 über die Kante hinaus. Sehr genau, aber das Band wird in schmale Streifen geschnitten, und Kategoriefarben verschwinden auf einem gleichfarbigen Band.'] };
function ankerTiles(cls = 'third', w = 440) {
	const out = [];
	[[DG, D(1989, 11, 9), 'Deutsche Geschichte 1989–90 (Bonner Republik)'], [HB, D(1989, 11, 9), 'Herbst 1989 (Egon Krenz, Koralle)']].forEach(([CH, d, t]) => Object.entries(ANK).forEach(([a, [code, name]]) => {
		const L = lay(CH, 'D3'); out.push(tile(crop(c => drawD(c, CH, 'D3', { L, anchor: a }), { w, h: 300, z: 1, fx: L.sc.X(d), fy: L.lineY - 20 }), cls, `<b>${code}</b> · ${name} · ${t}`));
	}));
	return out.join('');
}
function ankerSec() { return sec('Anker der Ereignisse auf der Linie', `<p class="lead">Der runde Anker aus Runde 6 sitzt mitten auf der Linie und verdeckt damit die Epoche. Neu (für D1–D3): Der Anker sitzt auf der Kante, auf der die Karte steht. Gezeigt mit D3 bei 100 %.</p><ul class="facts">${Object.values(ANK).map(([c, n, d]) => `<li><b>${c} ${n}:</b> ${d}</li>`).join('')}</ul><div class="tiles" style="margin-top:14px">${ankerTiles()}</div>`, 'anker'); }

/* ── Seiten ── */
function dPage(v) {
	let h = '';
	if (v === 'D0') {
		h += sec('Die echten Bilder vom 07.12.2026', `<div class="shots">${['10-zeitstrahl-80jahre-ganz.png|10 · eingepasst (21 %): ein Strich mit Pünktchen', '11-zeitstrahl-dicht-30.png|11 · 30 %: Zahlenkreise, angeschnitten', '12-zeitstrahl-dicht-45.png|12 · 45 %: Türme aus leeren Kästen', '13-zeitstrahl-dicht-70.png|13 · 70 %: Stiele durch fremde Karten', '13b-zeitstrahl-dicht-70-oben.png|13b · oberer Teil des Turms', '14-zeitstrahl-dicht-100.png|14 · 100 %: Perlenkette auf der Linie', '15-zeitstrahl-1960er-100.png|15 · die 1960er: so soll es aussehen', '16-zeitstrahl-herbst89-ganz.png|16 · Herbst 1989 eingepasst: 1430 hoch', '17-zeitstrahl-herbst89-100.png|17 · Herbst 1989 bei 100 %'].map(s => { const [f, t] = s.split('|'); return `<figure><a href="screenshots/heute/${f}"><img src="screenshots/heute/${f}" width="1440" height="900" alt="Bild ${t}" loading="lazy"></a><figcaption>${t}</figcaption></figure>`; }).join('')}</div>`);
		h += sec('Höhe des Frames', `<p class="lead">Deutsche Geschichte und Herbst 1989 werden heute je rund <b>1430</b> hoch (Bild 13b, 16). Ein leerer Zeitstrahl ist 360 hoch.</p>`);
		return h;
	}
	h += sec('Gilt für D1, D2 und D3 gleich', `<ul class="facts">${COMMON.map(x => `<li>${x}</li>`).join('')}</ul>`, 'common');
	h += sec('Höhe und Breite des Frames', heightTable([v]), 'heights');
	['100', '70', '45', '30', 'fit'].forEach(k => { h += sec(SIT[k], `<div class="tiles">${tile(sitSpec(v, k, 900, 520), 'wide', `${v} · ${sitCap(v, k)}`)}${shot(SHOT[k][0], 'Heute: ' + SHOT[k][1], `D0 heute · ${SHOT[k][1]}`)}</div>`, `sit-${k}`); });
	['hb100', 'hbfit'].forEach(k => { h += sec(SIT[k], `<div class="tiles">${tile(sitSpec(v, k, 900, 560), 'wide', `${v} · ${sitCap(v, k)}`)}${shot(SHOT[k][0], 'Heute: ' + SHOT[k][1], `D0 heute · ${SHOT[k][1]}`)}</div>`, `sit-${k}`); });
	h += steps('Bildfolge: dichte Stelle sehen → hineinsehen → wählen → wieder zu', v === 'D2' ? 'Deutsche Geschichte, Gruppe 1989–1990.' : 'Deutsche Geschichte, von der Übersicht aus.', flowOpen(v).map(s => ({ ...s, cls: 'full' })), 'flow-open');
	h += steps('Bildfolge: neues Ereignis mitten in die dichte Stelle', '„Regierung tritt zurück“, 7. Nov. 1989, zwischen Alexanderplatz-Demo (4. Nov.) und Mauerfall (9. Nov.).', flowInsert(v).map(s => ({ ...s, cls: 'full' })), 'flow-insert');
	h += sec('Telefon: die dichte Stelle 1989–1990', `<div class="tiles">${tile(phoneD(v), 'phone', `${v} · ${PHONE[v]}`)}${v === 'D2' ? tile(phoneD(v, true), 'phone', 'D2 · nach „Alle 9 zeigen“: eine Zeile je Ereignis, „Zuklappen“ oben') : ''}${tile(phoneD('D0'), 'phone', 'D0 · Runde 6 heute: jede Karte voll, man wischt lange')}</div>`, 'phone');
	return h;
}
const PHONE = { D1: 'In der dichten Stelle werden aus Karten Zeilen (48 hoch): Titel und Datum. Mauerfall bleibt Bildkarte.', D2: 'Die Gruppe ist eine Karte mit „Alle 9 zeigen“ (44 hoch).', D3: 'Wie D1, links stehen in der Lupe Monate statt Jahre; ein grauer Streifen markiert sie.' };
const COMMON = [
	'<b>Zoomtreppe statt leerer Kästen:</b> ab 60 % Karten; von 35 bis 60 % Etiketten in Bildschirmgröße (Titel 12, Datum 11, Bild als kleine Vorschau); unter 35 % eine Übersicht mit Dichtestreifen je Jahr in Kategoriefarben, den Epochen und den Namen der großen Ereignisse.',
	'<b>Länge nach Inhalt (D-h):</b> Die Linie endet nach dem letzten Ereignis (Herbst 1989: am 1. Jan. 1990 statt Sept. 1990). Ein gestricheltes „später“ zeigt, dass sie sich verlängern lässt.',
	'<b>Schrift liegt über Stielen:</b> Jahre und Epochennamen stehen auf weißem Grund. Kein Stiel kreuzt mehr Text.',
	'<b>Eine Epoche auf der Linie:</b> Überlappende Epochen stehen als Klammern darunter (wie in Runde 6, F14).',
	'<b>Anker auf der Kante (A1):</b> Ereignisse hängen als gefüllter Punkt (r 4,5, große 6) an der Kante von Linie oder Epoche, auf der Seite ihrer Karte. Die Epoche bleibt ein durchgehendes Band. Vergleich unter „Nebeneinander“.',
	'<b>Stiele knicken schräg:</b> erst 8 senkrecht aus der Karte, dann schräg zum Punkt. Das ersetzt den waagrechten Knick aus Runde 6, der bei vielen Karten übereinanderlag.',
];
function heightTable(vs) {
	const row = v => { const a = lay(DG, v), b = lay(HB, v); return `<tr><td><b>${v}</b> ${VD[v].name}</td><td>${Math.round(a.W)} × <b>${Math.round(a.H)}</b></td><td>${Math.round(b.W)} × <b>${Math.round(b.H)}</b></td></tr>`; };
	return `<table class="feat"><thead><tr><th>Variante</th><th>Deutsche Geschichte (B × H)</th><th>Herbst 1989 (B × H)</th></tr></thead><tbody><tr><td><b>D0</b> heute</td><td>6496 × <b>1430</b></td><td>1056 × <b>1430</b></td></tr>${vs.map(row).join('')}</tbody></table>`;
}
function dOverview() {
	let h = sec('Worin sie sich unterscheiden', `<table class="feat"><thead><tr><th>Kürzel</th><th>In einem Satz</th><th>Muss man klicken, um alles zu sehen?</th><th>Höhe Deutsche Geschichte</th></tr></thead><tbody><tr><td><a href="#D0" data-go="D0"><b>D0</b></a></td><td>Heute: Türme aus Karten.</td><td>nein, aber man muss scrollen</td><td>1430</td></tr>${['D1', 'D2', 'D3'].map(v => `<tr><td><a href="#${v}" data-go="${v}"><b>${v}</b></a> ${VD[v].name}</td><td>${VD[v].short}</td><td>${v === 'D2' ? 'ja, die Gruppe aufklappen' : 'nein'}</td><td>${Math.round(lay(DG, v).H)}</td></tr>`).join('')}</tbody></table>`, 'diff');
	h += sec('Gilt für D1, D2 und D3 gleich', `<ul class="facts">${COMMON.map(x => `<li>${x}</li>`).join('')}</ul>`, 'common');
	h += ankerSec();
	['100', '45', 'fit', 'hb100'].forEach(k => {
		h += sec(`Nebeneinander · ${SIT[k]}`, `<div class="tiles">${shot(SHOT[k][0], 'Heute: ' + SHOT[k][1], `<a href="#D0" data-go="D0"><b>D0</b></a> heute · ${SHOT[k][1]}`, 'half')}${['D1', 'D2', 'D3'].map(v => tile(sitSpec(v, k, 670, 420), 'half', `<a href="#${v}" data-go="${v}"><b>${v}</b></a> · ${VD[v].name}`)).join('')}</div>`, `cmp-${k}`);
	});
	return h + `<p class="lead">70 %, 30 % und „Herbst 1989 eingepasst“ stehen auf den Seiten der Varianten.</p>`;
}
function rPage(v) {
	let h = '';
	const r0 = { below: ['23-projektplan-ziehen-draussen.png', 'Bild 23: ganz draußen'], right: ['25-projektplan-balken-rechts-raus.png', 'Bild 25: rechts heraus'], left: ['23-projektplan-ziehen-draussen.png', 'heute wie unten: frei heraus'], over: ['22-projektplan-ziehen-rand.png', 'Bild 22: auf „Schulung Redaktion“'], out: ['24-projektplan-balken-draussen.png', 'Bild 24: unbemerkt eine Form'] };
	if (v === 'R0') { h += sec('Die echten Bilder vom 07.12.2026', `<div class="shots">${['20-projektplan.png|20 · Website-Relaunch; „Go-live“ zeigt nur „…“', '21-projektplan-balken-gewaehlt.png|21 · „Nutzertests“ gewählt', '22-projektplan-ziehen-rand.png|22 · über dem Rand: liegt auf „Schulung Redaktion“, Plakette zeigt Daten', '23-projektplan-ziehen-draussen.png|23 · ganz draußen', '24-projektplan-balken-draussen.png|24 · losgelassen: gewöhnliche Form', '25-projektplan-balken-rechts-raus.png|25 · nach rechts heraus: ebenfalls Form'].map(s => { const [f, t] = s.split('|'); return `<figure><a href="screenshots/heute/${f}"><img src="screenshots/heute/${f}" width="1440" height="900" alt="Bild ${t}" loading="lazy"></a><figcaption>${t}</figcaption></figure>`; }).join('')}</div>`); return h; }
	const T = { below: 'Nach unten über die letzte Zeile', right: 'Nach rechts über das Ende', left: 'Nach links vor den Start', over: 'Auf einem anderen Balken ablegen', out: 'Bewusst heraus' };
	Object.keys(T).forEach(k => { h += `<section class="sec" data-od-id="r-${k}"><h3>${T[k]}</h3>${k === 'out' ? '<p class="lead">Gleich in R1, R2 und R3. Ziehen allein löst nie mehr einen Balken aus dem Plan.</p>' : ''}<ol class="steps r4"><li class="ref">${shotCrop(r0[k][0], 'R0 heute · ' + r0[k][1])}</li>${rScen(v, k).map((s, i) => `<li><span class="n">${i + 1}</span>${tile(s.spec, 'r', s.cap)}</li>`).join('')}</ol></section>`; });
	h += `<section class="sec" data-od-id="r-extra"><h3>Meilenstein und Ereignis</h3><p class="lead">Heute rasten Ereignisse und Epochen auf der Linie ein. Ob sie sich ebenfalls herausziehen lassen, zeigen die Bilder nicht (F18). Vorschlag: gleiche Regel wie beim Balken. Senkrecht gibt es nichts zu ziehen, die Karte sucht sich ihren Platz selbst.</p><ol class="steps r4">${rExtra(v).map((s, i) => `<li><span class="n">${i + 1}</span>${tile(s.spec, 'r', s.cap)}</li>`).join('')}</ol></section>`;
	return h;
}
const CROP = { '22-projektplan-ziehen-rand.png': [960, 560], '23-projektplan-ziehen-draussen.png': [960, 640], '24-projektplan-balken-draussen.png': [960, 640], '25-projektplan-balken-rechts-raus.png': [1100, 560] };
function shotCrop(f, cap) { const [cx, cy] = CROP[f] || [720, 450], s = .5, l = Math.round(Math.min(0, Math.max(-(1440 * s - RW), -(cx * s - RW / 2)))), t = Math.round(Math.min(0, Math.max(-(900 * s - RH), -(cy * s - RH / 2)))); return `<figure class="tile r"><a class="crop" href="screenshots/heute/${f}" style="width:${RW}px;height:${RH}px"><img src="screenshots/heute/${f}" width="${1440 * s}" height="${900 * s}" style="left:${l}px;top:${t}px" alt="${cap}" loading="lazy"></a><figcaption>${cap}. Ausschnitt; Klick zeigt das ganze Bild.</figcaption></figure>`; }
function rOverview() {
	let h = sec('Worin sie sich unterscheiden', `<table class="feat"><thead><tr><th>Kürzel</th><th>In einem Satz</th><th>Über den Rand</th><th>Auf einen anderen Balken</th><th>Heraus aus dem Plan</th></tr></thead><tbody><tr><td><a href="#R0" data-go="R0"><b>R0</b></a></td><td>Heute: frei heraus, wird unbemerkt eine Form.</td><td>Balken verlässt den Plan</td><td>liegt unbemerkt darauf</td><td>einfach hinausziehen</td></tr>${['R1', 'R2', 'R3'].map(v => `<tr><td><a href="#${v}" data-go="${v}"><b>${v}</b></a> ${VR[v].name}</td><td>${VR[v].short}</td><td>${{ R1: 'stoppt, Plakette „Planende“', R2: 'Plan wächst sofort', R3: 'stoppt; Fläche anbieten, Loslassen darauf vergrößert' }[v]}</td><td>${v === 'R1' ? 'Warnung, bleibt darauf' : 'Zeile bekommt zweite Bahn'}</td><td>nur „⋯ Als Form herauslösen“</td></tr>`).join('')}</tbody></table>`, 'rdiff');
	const T = { right: 'Nach rechts über das Ende · Schritt 2', below: 'Unter die letzte Zeile · Schritt 2', over: 'Auf einem anderen Balken · Schritt 3' };
	Object.entries(T).forEach(([k, t]) => { const i = k === 'over' ? 2 : 1; h += `<section class="sec" data-od-id="rcmp-${k}"><h3>Nebeneinander · ${t}</h3><div class="tiles">${shotCrop({ right: '25-projektplan-balken-rechts-raus.png', below: '23-projektplan-ziehen-draussen.png', over: '22-projektplan-ziehen-rand.png' }[k], 'R0 heute')}${['R1', 'R2', 'R3'].map(v => tile(rScen(v, k)[i].spec, 'r', `<a href="#${v}" data-go="${v}"><b>${v}</b></a> · ${VR[v].name}`)).join('')}</div></section>`; });
	return h;
}
function ePage() {
	const L = lay(DG, 'D3'), H = lay(HB, 'D3');
	return sec('Zeitstrahl: D3 Lupe, mit der Liste aus D2 und der Übersicht für alle', `<p class="lead">Empfehlung <b>D3</b>. Dazu die Liste beim Überfahren (D-g) in der Übersicht, die Zoomtreppe und die Länge nach Inhalt. Wird eine Lupe 8-fach und reicht trotzdem nicht, rücken die Karten wie in D1 zur Seite. Höhe: Deutsche Geschichte <b>${Math.round(L.H)}</b> statt 1430, Herbst 1989 <b>${Math.round(H.H)}</b> statt 1430. Alle Werte stehen in <code>runde6b.md</code>.</p><div class="tiles">${tile(sitSpec('D3', '100', 1360, 560), 'full', 'D3 · Deutsche Geschichte bei 100 %')}${tile(sitSpec('D3', 'fit', 1360, 300), 'full', 'D3 · eingepasst')}${tile(sitSpec('D3', 'hbfit', 1360, 560), 'full', 'D3 · Herbst 1989 eingepasst')}</div>`, 'e-d')
		+ ankerSec()
		+ sec('Projektplan: R3 Angebot am Rand, Überschneidung mit zweiter Bahn', `<p class="lead">Empfehlung <b>R3</b>. Ziehen ändert nur Datum und Zeile. Am Rand stoppt der Balken; die Fläche daneben vergrößert den Plan nur, wenn man darauf loslässt. Liegt er auf einem anderen Balken, bekommt die Zeile eine zweite Bahn. Heraus nur über „⋯ Als Form herauslösen“. Dieselbe Regel gilt für Meilensteine und für Ereignisse und Epochen am Ende der Zeitstrahl-Linie.</p><ol class="steps r4">${[...rScen('R3', 'right'), rScen('R3', 'over')[2]].map((s, i) => `<li><span class="n">${i + 1}</span>${tile(s.spec, 'r', s.cap)}</li>`).join('')}</ol>`, 'e-r');
}
Object.assign(window, { VD, VR, dPage, rPage, dOverview, rOverview, ePage, sitSpec, flowOpen, flowInsert, phoneD, lay, heightTable });
