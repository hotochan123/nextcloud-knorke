/* Runde 6 · Anlegen: I1 eigenes Werkzeug „Zeit“, I2 Galerie „Einfügen“, I3 Galerie + Startkarte. Dazu die leeren Zustände. */
/* Kleine Vorschaubilder (für Menü und Galerie) */
function miniPlan(c, x, y, w, h) {
	rr(c, x, y, w, h, 6); c.fillStyle = WHITE; c.fill(); c.strokeStyle = PAL.grau[1]; c.lineWidth = 1; c.stroke();
	const rows = [['hellblau', .05, .35], ['rosa', .3, .62], ['salbei', .55, .9]], rh = (h - 16) / 3;
	c.fillStyle = HAIR; c.fillRect(x + w * .22, y + 6, 1, h - 12);
	rows.forEach(([col, a, b], i) => { const yy = y + 10 + i * rh; c.beginPath(); c.arc(x + 9, yy + rh / 2, 3, 0, 7); c.fillStyle = PAL[col][1]; c.fill(); c.fillStyle = PAL.grau[0]; c.fillRect(x + 15, yy + rh / 2 - 2, w * .22 - 20, 4); const bx = x + w * .22 + 4 + (w * .78 - 8) * a, bw = (w * .78 - 8) * (b - a); rr(c, bx, yy + 4, bw, rh - 8, 3); c.fillStyle = PAL[col][0]; c.fill(); c.strokeStyle = PAL[col][1]; c.stroke(); });
	const mx = x + w * .9, my = y + 10 + 2.5 * rh; c.beginPath(); c.moveTo(mx, my - 5); c.lineTo(mx + 5, my); c.lineTo(mx, my + 5); c.lineTo(mx - 5, my); c.closePath(); c.fillStyle = INK; c.fill();
}
function miniChron(c, x, y, w, h) {
	rr(c, x, y, w, h, 6); c.fillStyle = WHITE; c.fill(); c.strokeStyle = PAL.grau[1]; c.lineWidth = 1; c.stroke();
	const ly = y + h * .66; c.fillStyle = LINE; c.fillRect(x + 8, ly - 1.5, w - 16, 3); rr(c, x + w * .3, ly - 4, w * .45, 8, 3); c.fillStyle = PAL.tuerkis[1]; c.fill();
	[[.18, 'koralle', 1], [.5, 'indigo', 1], [.82, 'salbei', 0]].forEach(([f, col, img]) => { const cx = x + w * f, cw = w * .24, ch = h * .42, cy = y + 6; c.strokeStyle = PAL[col][1]; c.beginPath(); c.moveTo(cx, cy + ch); c.lineTo(cx, ly); c.stroke(); rr(c, cx - cw / 2, cy, cw, ch, 3); c.fillStyle = WHITE; c.fill(); c.strokeStyle = rgba(PAL[col][1], .5); c.stroke(); if (img) { c.fillStyle = PAL.grau[0]; c.fillRect(cx - cw / 2 + 2, cy + 2, cw - 4, ch * .5); } c.fillStyle = PAL[col][1]; c.fillRect(cx - cw / 2 + 3, cy + ch - 7, cw * .6, 3); c.beginPath(); c.arc(cx, ly, 3.5, 0, 7); c.fillStyle = WHITE; c.fill(); c.lineWidth = 2; c.strokeStyle = PAL[col][1]; c.stroke(); c.lineWidth = 1; });
}
function miniOther(c, k, x, y, w, h) {
	rr(c, x, y, w, h, 6); c.fillStyle = WHITE; c.fill(); c.strokeStyle = PAL.grau[1]; c.lineWidth = 1; c.stroke();
	const cx = x + w / 2, cy = y + h / 2;
	if (k === 'table') { for (let i = 0; i < 4; i++) for (let j = 0; j < 3; j++) { c.fillStyle = j === 0 ? PAL.grau[0] : WHITE; c.fillRect(x + 10 + i * (w - 20) / 4, y + 10 + j * (h - 20) / 3, (w - 20) / 4 - 2, (h - 20) / 3 - 2); c.strokeStyle = HAIR; c.strokeRect(x + 10 + i * (w - 20) / 4, y + 10 + j * (h - 20) / 3, (w - 20) / 4 - 2, (h - 20) / 3 - 2); } }
	if (k === 'mind') { [[-.32, -.25, 'hellblau'], [.32, -.25, 'salbei'], [-.32, .25, 'orange'], [.32, .25, 'lila']].forEach(([a, b, col]) => { c.strokeStyle = PAL[col][1]; c.lineWidth = 2; c.beginPath(); c.moveTo(cx, cy); c.quadraticCurveTo(cx + a * w * .5, cy, cx + a * w, cy + b * h); c.stroke(); rr(c, cx + a * w - 14, cy + b * h - 7, 28, 14, 7); c.fillStyle = PAL[col][0]; c.fill(); }); c.lineWidth = 1; rr(c, cx - 20, cy - 9, 40, 18, 9); c.fillStyle = INK; c.fill(); }
	if (k === 'swim') { for (let i = 0; i < 3; i++) { c.fillStyle = i % 2 ? '#f6f6f5' : WHITE; c.fillRect(x + 6, y + 8 + i * (h - 16) / 3, w - 12, (h - 16) / 3); c.fillStyle = PAL.grau[0]; c.fillRect(x + 6, y + 8 + i * (h - 16) / 3, 12, (h - 16) / 3 - 1); } [[.3, 0], [.55, 1], [.8, 2]].forEach(([f, r]) => { rr(c, x + w * f - 14, y + 12 + r * (h - 16) / 3, 28, (h - 16) / 3 - 8, 3); c.fillStyle = WHITE; c.fill(); c.strokeStyle = LINE; c.stroke(); }); }
	if (k === 'org') { rr(c, cx - 18, y + 10, 36, 16, 3); c.fillStyle = PAL.indigo[0]; c.fill(); c.strokeStyle = LINE; c.beginPath(); c.moveTo(cx, y + 26); c.lineTo(cx, y + 36); c.moveTo(x + w * .2, y + 36); c.lineTo(x + w * .8, y + 36); [.2, .5, .8].forEach(f => { c.moveTo(x + w * f, y + 36); c.lineTo(x + w * f, y + 44); }); c.stroke(); [.2, .5, .8].forEach(f => { rr(c, x + w * f - 15, y + 44, 30, 14, 3); c.fillStyle = PAL.hellblau[0]; c.fill(); }); }
}
const board = (fn, h = 380) => ({ w: 440, h, z: 1, ox: 0, oy: 0, label: '', draw: fn });
const TB = ['cursor', 'hand', '|', 'note', 'shapes', 'text-t', 'pen-nib', 'flow-arrow', 'frame-corners', 'calendar-dots', 'plus-square'];
/* Werkzeug-Menü I1: zwei Arten als Bild */
function zeitMenu(c, x, y, hov) {
	return menu(c, x, y, [{ head: 'Zeit' },
		{ big: 96, hov: hov === 'plan', draw: (c2, X, Y) => { miniPlan(c2, X + 4, Y + 10, 104, 76); txt(c2, 'Projektplan', X + 124, Y + 30, 15, { wt: 700, always: true }); drawText(c2, 'Balken und Meilensteine auf Wochen oder Monaten', { x: X + 124, y: Y + 42, w: 160, h: 44 }, { size: 12, align: 'left', valign: 'top', fixed: true, color: MUTED, lh: 1.3 }); } },
		{ big: 96, hov: hov === 'chron', draw: (c2, X, Y) => { miniChron(c2, X + 4, Y + 10, 104, 76); txt(c2, 'Zeitstrahl', X + 124, Y + 30, 15, { wt: 700, always: true }); drawText(c2, 'Ereignisse und Epochen auf echten Daten, auch vor Christus', { x: X + 124, y: Y + 42, w: 160, h: 44 }, { size: 12, align: 'left', valign: 'top', fixed: true, color: MUTED, lh: 1.3 }); } },
	], { w: 308 });
}
function tooltip(c, x, y, t) { font(c, 13, 400); const w = c.measureText(t).width + 16; rr(c, x, y, w, 26, 6); c.fillStyle = INK; c.fill(); txt(c, t, x + 8, y + 13, 13, { color: WHITE, always: true }); }
/* Galerie „Einfügen" (I2, I3) */
function gallery(c, x, y, hov) {
	const W = 640, H = 372; island(c, x, y, W, H, 16); txt(c, 'Einfügen', x + 24, y + 30, 18, { wt: 700, always: true }); icon(c, 'x', x + W - 40, y + 20, 20);
	const items = [['table', 'Tabelle', 'Zeilen und Spalten'], ['mind', 'Mindmap', 'Ideen um ein Zentrum'], ['swim', 'Swimlanes', 'Abläufe nach Zuständigkeit'], ['plan', 'Projektplan', 'Balken auf Wochen und Monaten'], ['chron', 'Zeitstrahl', 'Ereignisse auf echten Daten'], ['org', 'Organigramm', 'Wer gehört zu wem']];
	items.forEach(([k, n, s], i) => { const cx = x + 24 + (i % 3) * 200, cy = y + 60 + Math.floor(i / 3) * 152, on = hov === k; rr(c, cx - 4, cy - 4, 192, 148, 12); c.fillStyle = on ? '#e3eff6' : WHITE; c.fill(); if (on) { c.strokeStyle = SEL; c.lineWidth = 2; c.stroke(); }
		if (k === 'plan') miniPlan(c, cx + 4, cy + 4, 176, 84); else if (k === 'chron') miniChron(c, cx + 4, cy + 4, 176, 84); else miniOther(c, k, cx + 4, cy + 4, 176, 84);
		txt(c, n, cx + 6, cy + 108, 14, { wt: 700, always: true }); txt(c, s, cx + 6, cy + 127, 12, { color: MUTED, always: true, maxW: 176 }); });
}
/* ── leere Zustände (direkt nach dem Anlegen) ── */
function emptyPlanModel() { return { title: 'Projektplan', start: D(2026, 11, 30), unit: 'week', n: 12, today: D(2026, 12, 6), rows: [{ name: 'Zeile 1', col: 'hellblau', bars: [] }, { name: 'Zeile 2', col: 'tuerkis', bars: [] }, { name: 'Zeile 3', col: 'salbei', bars: [] }], deps: [] }; }
function drawEmptyPlan(c) {
	const P = emptyPlanModel(), L = drawPlan(c, P, 'Z1', { edit: true, sel: 'plan' }), R = L.rows[0], x0 = L.xOf(P.start + 7), x1 = L.xOf(P.start + 35);
	rr(c, x0, R.y + 16, x1 - x0, 48, 8); c.fillStyle = 'rgba(0,103,158,.05)'; c.fill(); c.setLineDash([6, 5]); c.strokeStyle = SEL; c.lineWidth = 1.5; c.stroke(); c.setLineDash([]);
	icon(c, 'plus', x0 + 14, R.y + 31, 18, SEL); txt(c, 'Zieh hier einen Balken auf', x0 + 40, R.y + 40, 14, { wt: 700, color: SEL });
	txt(c, 'oder fahr über eine Zeile: der blasse Balken zeigt, wo er entsteht', L.xOf(P.start + 7), L.rows[1].y + 40, 13, { color: MUTED });
	return { W: L.W, H: L.H };
}
function drawEmptyChron(c) {
	const W = 1100, H = 360, ly = 250, pad = 60, xOf = t => pad + (t - 2016) * ((W - 2 * pad) / 12);
	frame(c, { x: 0, y: 0, w: W, h: H, title: 'Zeitstrahl' });
	c.fillStyle = LINE; c.fillRect(pad, ly - 3, W - 2 * pad, 6);
	for (let y = 2016; y <= 2028; y++) { const x = xOf(y); c.fillStyle = MUTED; c.fillRect(x - .5, ly + 8, 1, 6); txt(c, String(y), x, ly + 30, y % 2 ? 12 : 13, { align: 'center', wt: y % 2 ? 400 : 700, color: y % 2 ? MUTED : INK }); }
	const tx = xOf(2026 + 11 / 12); c.fillStyle = PAL.koralle[1]; c.fillRect(tx - 1, 60, 2, ly - 60 + 40); rr(c, tx - 28, 64, 56, 20, 10); c.fill(); txt(c, 'Heute', tx, 74, 12, { wt: 700, color: WHITE, align: 'center' });
	/* Enden zum Verlängern, in beide Richtungen (§3.4 Punkt 13) */
	[[pad, 'caret-left', 'früher'], [W - pad, 'caret-right', 'später']].forEach(([x, i, t], k) => { c.beginPath(); c.arc(x, ly, 16, 0, 7); c.fillStyle = WHITE; c.fill(); c.strokeStyle = SEL; c.lineWidth = 2; c.stroke(); icon(c, i, x - 9, ly - 9, 18, SEL); txt(c, t, x, ly - 30, 12, { color: SEL, wt: 700, align: 'center' }); void k; });
	const gx = xOf(2021), gw = 300, gy = 70; rr(c, gx - gw / 2, gy, gw, 100, 10); c.fillStyle = 'rgba(0,103,158,.05)'; c.fill(); c.setLineDash([6, 5]); c.strokeStyle = SEL; c.lineWidth = 1.5; c.stroke(); c.beginPath(); c.moveTo(gx, gy + 100); c.lineTo(gx, ly); c.stroke(); c.setLineDash([]);
	txt(c, 'Klick auf die Linie: Ereignis', gx, gy + 34, 15, { wt: 700, color: SEL, align: 'center' }); txt(c, 'Entlang ziehen: Zeitraum', gx, gy + 60, 15, { wt: 700, color: SEL, align: 'center' }); txt(c, 'Ein Foto auf die Linie ziehen: Bildkarte', gx, gy + 82, 12, { color: MUTED, align: 'center' });
	plusBtn(c, gx, ly);
	return { W, H };
}
const emptyPlanTile = (cap, cls = 'wide', w = 900) => ({ spec: (() => { const sp = fit(drawEmptyPlan, { w, extraH: 70, shiftY: 70 }); sp.draw = both(sp.draw, screen(c => ctxbar(c, w / 2, 10, planCtx(), { align: 'center' }))); return sp; })(), cls, cap });
function flowI1() {
	return steps('I1 · Eigenes Werkzeug „Zeit“', 'Ein neues Werkzeug zwischen Frame und Einfügen, Taste Z. Ein Klick öffnet beide Arten als Bild mit einem Satz.', [
		{ spec: board(c => { toolbar(c, 8, 8, { items: TB, hover: 'calendar-dots', badge: 'calendar-dots' }); tooltip(c, 70, 8 + 4 + 12 + 44 * 7 + 10, 'Zeit (Z)'); pointer(c, 36, 8 + 4 + 12 + 44 * 7 + 24); }), cap: '<b>Werkzeug sichtbar.</b> Eigenes Symbol, zum Start mit „Neu“ markiert.' },
		{ spec: board(c => { toolbar(c, 8, 8, { items: TB, active: 'calendar-dots' }); zeitMenu(c, 72, 120, 'plan'); pointer(c, 200, 200); }), cap: '<b>Beide Arten als Bild.</b> „Projektplan“ (bisher „Zeitplan“) und „Zeitstrahl“, je mit einem Satz.' },
		{ spec: board(c => { toolbar(c, 8, 8, { items: TB, active: 'calendar-dots' }); c.save(); c.setLineDash([6, 5]); c.strokeStyle = SEL; c.lineWidth = 1.5; rr(c, 90, 120, 320, 180, 8); c.stroke(); c.restore(); c.fillStyle = 'rgba(0,103,158,.05)'; rr(c, 90, 120, 320, 180, 8); c.fill(); for (let i = 1; i < 4; i++) { c.fillStyle = 'rgba(0,103,158,.25)'; c.fillRect(90 + i * 80, 120, 1, 180); } pointer(c, 410, 300); plakette(c, 250, 120, '4 Wochen · 30. Nov. – 27. Dez.'); hint(c, 250, 330, 'Klicken: 12 Wochen ab dieser Woche', { align: 'center' }); }), cap: '<b>Aufziehen oder klicken.</b> Die Plakette zählt die Länge mit; ein Klick nimmt 12 Wochen.' },
		emptyPlanTile('<b>Danach.</b> Eine Geisterzeile sagt, was als Nächstes geht; die Kontextleiste bietet „Balken“ und „Meilenstein“.', 'wide', 900),
	], 'flow-i1');
}
function flowI2() {
	return steps('I2 · Galerie „Einfügen“ für alle Diagramme', 'Der heutige Knopf „Einfügen“ (unten in der Werkzeugleiste) öffnet eine Galerie mit Vorschau und einem Satz je Diagramm.', [
		{ spec: board(c => { toolbar(c, 8, 8, { hover: 'plus-square' }); tooltip(c, 70, 8 + 4 + 12 + 44 * 7 + 10, 'Einfügen (I)'); pointer(c, 36, 8 + 4 + 12 + 44 * 7 + 24); }), cap: '<b>Einfügen.</b> Der Knopf ist schon da; heute ist er nur für Bilder und Dateien.' },
		{ spec: { w: 900, h: 420, z: 1, ox: 0, oy: 0, label: '', draw: c => { toolbar(c, 8, 8, { active: 'plus-square' }); c.fillStyle = 'rgba(25,27,29,.2)'; c.fillRect(0, 0, 900, 420); gallery(c, 160, 24, 'chron'); pointer(c, 600, 300); } }, cls: 'wide', cap: '<b>Galerie.</b> Sechs Diagramme mit Vorschau. Bilder und Dateien bleiben im selben Dialog unter einem eigenen Reiter (nicht gezeigt).' },
		{ spec: (() => { const sp = fit(drawEmptyChron, { w: 900, extraH: 70, shiftY: 70 }); sp.draw = both(sp.draw, screen(c => ctxbar(c, 450, 10, chronCtx({ from: '2016', to: '2028' }), { align: 'center' }))); return sp; })(), cls: 'wide', cap: '<b>Danach (Zeitstrahl).</b> Die Linie zeigt, was geht. Die Enden lassen sich in beide Richtungen ziehen; heute wächst die Linie nur nach rechts.' },
	], 'flow-i2');
}
/* I3: Galerie + Startkarte im Objekt (Start, Einheit, Länge gleich festlegen) */
function startCard(c, x, y, kind) {
	const W = 520, H = 172; island(c, x, y, W, H, 12);
	txt(c, kind === 'plan' ? 'Projektplan einrichten' : 'Zeitstrahl einrichten', x + 20, y + 28, 16, { wt: 700, always: true });
	const F = kind === 'plan' ? [['Ab', '30. Nov. 2026', 170, 'calendar-blank'], ['Einheit', 'Woche', 130, 'caret-down'], ['Länge', '12 Wochen', 150]] : [['Von', '1945', 140], ['Bis', '2025', 140], ['Einheit', 'Jahr', 170, 'caret-down']];
	let xx = x + 16; F.forEach(([l, v, w, i], k) => { rr(c, xx, y + 52, w, 44, 8); c.fillStyle = WHITE; c.fill(); c.strokeStyle = k === 0 ? SEL : '#8a8c8e'; c.lineWidth = k === 0 ? 2 : 1; c.stroke(); txt(c, l, xx + 10, y + 63, 10, { color: MUTED, always: true }); txt(c, v, xx + 10, y + 80, 14, { always: true, wt: k === 0 ? 700 : 400 }); if (i) icon(c, i, xx + w - 28, y + 65, 18); xx += w + 10; });
	txt(c, kind === 'plan' ? 'Später änderbar am Achsenkopf. Daten bleiben dabei fest.' : 'Auch „44 v. Chr.“ oder „65 Mio. v. Chr.“. Logarithmisch: im Menü Einheit.', x + 20, y + 118, 12, { color: MUTED, always: true });
	rr(c, x + W - 120, y + 128, 104, 36, 18); c.fillStyle = SEL; c.fill(); txt(c, 'Fertig', x + W - 68, y + 146, 14, { wt: 700, color: WHITE, align: 'center', always: true });
	txt(c, 'Überspringen', x + W - 140, y + 146, 14, { color: SEL, wt: 700, align: 'right', always: true });
}
function flowI3() {
	return steps('I3 · Mein Vorschlag: Galerie, dazu eine Startkarte im Objekt', 'Wie I2, aber das neue Objekt fragt einmal die drei Dinge, ohne die es nicht sinnvoll aussieht: ab wann, in welcher Einheit, wie lang. Beim Zeitstrahl löst das den heutigen Haken, dass man erst den Start setzen muss (§3.4 Punkt 13). Das Werkzeug „Frame“ behält beide Varianten als Verknüpfung, damit niemand sie verliert.', [
		{ spec: { w: 900, h: 420, z: 1, ox: 0, oy: 0, label: '', draw: c => { toolbar(c, 8, 8, { active: 'plus-square' }); c.fillStyle = 'rgba(25,27,29,.2)'; c.fillRect(0, 0, 900, 420); gallery(c, 160, 24, 'chron'); pointer(c, 600, 300); } }, cls: 'wide', cap: '<b>Galerie</b> wie in I2.' },
		{ spec: (() => { const sp = fit(drawEmptyChron, { w: 670 }); sp.draw = both(sp.draw, screen(c => { c.fillStyle = 'rgba(243,242,240,.6)'; c.fillRect(0, 0, 670, sp.h); startCard(c, 75, 40, 'chron'); })); return sp; })(), cls: 'half', cap: '<b>Zeitstrahl: Startkarte im Objekt.</b> Von, Bis, Einheit. Getippte Jahre wie „44 v. Chr.“ gehen.' },
		{ spec: (() => { const sp = fit(drawEmptyPlan, { w: 670 }); sp.draw = both(sp.draw, screen(c => { c.fillStyle = 'rgba(243,242,240,.6)'; c.fillRect(0, 0, 670, sp.h); startCard(c, 75, 50, 'plan'); })); return sp; })(), cls: 'half', cap: '<b>Projektplan: Startkarte.</b> Ab, Einheit, Länge. Datum im Format der Sprache („30. Nov. 2026“), nicht 11/30/2026.' },
		emptyPlanTile('<b>Danach</b> wie I1: Geisterzeile und Kontextleiste.', 'wide', 900),
	], 'flow-i3');
}
Object.assign(window, { flowI1, flowI2, flowI3, drawEmptyPlan, drawEmptyChron, miniPlan, miniChron, gallery, zeitMenu });
