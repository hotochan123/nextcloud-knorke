/* Runde 6 · Bildfolgen: I1–I3 (Anlegen) und Abläufe A2–A8 (§6). Jeder Schritt ist eine Kachel. */
const clone = o => JSON.parse(JSON.stringify(o));
/* Eingabefeld auf der Leinwand (Name tippen), Bildschirmgrößen ÷ Zoom */
function editField(c, x, y, w, h, text, o = {}) {
	const z = c.Z; rr(c, x, y, w, h, 6 / z); c.fillStyle = WHITE; c.fill(); c.strokeStyle = SEL; c.lineWidth = 2 / z; c.stroke();
	const s = (o.size || 14) / z; font(c, s, 700); c.fillStyle = INK; c.textAlign = 'left'; c.textBaseline = 'middle'; c.fillText(text, x + 8 / z, y + h / 2); const cw = c.measureText(text).width;
	c.fillStyle = SEL; c.fillRect(x + 9 / z + cw, y + h / 2 - s * .6, 1.5 / z, s * 1.2);
}
function ghostDiamond(c, x, y, s = 11) { c.beginPath(); c.moveTo(x, y - s); c.lineTo(x + s, y); c.lineTo(x, y + s); c.lineTo(x - s, y); c.closePath(); c.fillStyle = 'rgba(0,103,158,.12)'; c.fill(); c.setLineDash([4 / c.Z, 3 / c.Z]); c.strokeStyle = SEL; c.lineWidth = 1.5 / c.Z; c.stroke(); c.setLineDash([]); }
/* Datumswähler (NcDateTimePicker, vereinfacht): Monat, Wochentage, Bereich */
function calPop(c, x, y, Y, M, a, b, o = {}) {
	const cell = o.touch ? 44 : 34, W = cell * 7 + 24, H = cell * 6 + 84; island(c, x, y, W, H, 12);
	icon(c, 'caret-left', x + 14, y + 16, 18); icon(c, 'caret-right', x + W - 32, y + 16, 18); txt(c, `${MON_L[M - 1]} ${Y}`, x + W / 2, y + 25, 15, { wt: 700, align: 'center', always: true });
	['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So'].forEach((d, i) => txt(c, d, x + 12 + i * cell + cell / 2, y + 56, 12, { color: MUTED, align: 'center', always: true }));
	const first = D(Y, M, 1), off = (DT(first).getUTCDay() + 6) % 7, days = D(Y, M + 1, 1) - first;
	for (let d = 0; d < days; d++) {
		const n = first + d, k = d + off, cx = x + 12 + (k % 7) * cell + cell / 2, cy = y + 76 + Math.floor(k / 7) * cell + cell / 2 - 4;
		const inR = a != null && n >= a && n <= b, end = n === a || n === b;
		if (inR && !end) { c.fillStyle = '#e3eff6'; c.fillRect(cx - cell / 2, cy - cell / 2 + 3, cell, cell - 6); }
		if (end) { c.beginPath(); c.arc(cx, cy, cell / 2 - 3, 0, 7); c.fillStyle = SEL; c.fill(); }
		txt(c, String(d + 1), cx, cy + .5, 13, { align: 'center', color: end ? WHITE : INK, wt: end ? 700 : 400, always: true });
	}
	return { w: W, h: H };
}
/* Schritt-Reihe: Kacheln mit großer Schrittnummer */
function steps(title, intro, list, id) { return `<section class="sec" data-od-id="${id || ''}"><h3>${title}</h3>${intro ? `<p class="lead">${intro}</p>` : ''}<ol class="steps">${list.map((s, i) => `<li><span class="n">${i + 1}</span>${tile(s.spec, s.cls || 'third', s.cap)}</li>`).join('')}</ol></section>`; }

/* ── Zeitplan-Grundlagen für die Abläufe (Variante Z1) ── */
const ZF = 'Z1';
const P2 = (() => { const p = clone(PLAN); p.rows[1].bars = p.rows[1].bars.filter(b => b.t !== 'Visuelles Design'); p.rows[1].ms = []; p.deps = [['Frontend-Umsetzung', 'Nutzertests']]; return p; })();
const LA = planLayout(P2, ZF, { edit: true }), rowY = ri => LA.rows[ri].y, rowMid = ri => LA.rows[ri].y + LA.rows[ri].h / 2;
const zcrop = (fn, fx, fy, o = {}) => crop(fn, { w: o.w || 440, h: o.h || 300, z: o.z ?? 1, fx, fy, label: o.label });
const withPlan = (P, extra, o = {}) => c => { const L = drawPlan(c, P, ZF, { edit: true, ...o }); extra && extra(c, L); return { W: L.W, H: L.H }; };
function flowA2() {
	const s0 = D(2027, 2, 8), e3 = D(2027, 2, 26), e4 = D(2027, 3, 5), fx = LA.xOf(s0) + 110, fy = rowMid(1) - 10;
	const withBar = (e, t = 'Visuelles Design') => { const p = clone(P2); p.rows[1].bars.push({ t, s: s0, e, who: null }); return p; };
	const S = [];
	S.push({ spec: zcrop(withPlan(P2, (c, L) => { const g = ghostBar(c, L, 1, s0, s0 + 4); pointer(c, g.x + 24, g.y + 26); hint(c, g.x, g.y + g.h + 22 / c.Z, 'Klicken: 1 Woche · Ziehen: so lang wie nötig'); }), fx, fy), cap: '<b>Balken anlegen.</b> Über einer leeren Stelle zeigt ein blasser Balken mit „+“, wo er entsteht.' });
	S.push({ spec: zcrop(withPlan(P2, (c, L) => { const g = ghostBar(c, L, 1, s0, e3, { plus: false }); trail(c, [g.x + 6, g.y + g.h / 2], [g.x + g.w - 4, g.y + g.h / 2]); pointer(c, g.x + g.w - 4, g.y + g.h / 2); plakette(c, g.x + g.w / 2, g.y, `${fmtRange(s0, e3)} · ${durTxt(s0, e3)}`); }), fx, fy), cap: '<b>Ziehen.</b> Er rastet auf ganze Wochen; die Plakette zeigt Anfang, Ende und Dauer.' });
	S.push({ spec: zcrop(withPlan(withBar(e3, ''), (c, L) => { const b = findBar(L, ''); editField(c, b.x + 6, b.y + 8, b.w - 12, 30, 'Visuelles Des'); hint(c, b.x, b.y + b.h + 20 / c.Z, 'Eingabe: fertig · Esc: ohne Namen'); }), fx, fy), cap: '<b>Loslassen.</b> Der Balken ist da und der Name gleich zum Tippen bereit.' });
	{ const fn = withPlan(withBar(e3), (c, L) => selBar(c, L, 'Visuelles Design')); const sp = zcrop(fn, fx + 230, fy + 120, { w: 900, h: 460, label: 'Zoom 100 %' }); const L = planLayout(withBar(e3), ZF, { edit: true }), b = findBar(L, 'Visuelles Design');
		sp.draw = both(fn, screen(c => { const [sx, sy] = toScr(sp, b.x, b.y); const cb = ctxbar(c, sx - 20, sy - 70, barCtx(b.b, { f: 'e' })); calPop(c, cb.x + 4 + 158, sy - 70 + cb.h + 6, 2027, 2, s0, e3); }));
		S.push({ spec: sp, cls: 'wide', cap: '<b>Aufs richtige Datum bringen.</b> Ausgewählt stehen Start, Ende und Dauer in der Kontextleiste. Ein Klick aufs Feld öffnet den Datumswähler; der Balken springt mit. Ziehen am Balken verschiebt ihn, die Plakette zeigt dabei die neuen Daten.' });
	}
	return steps('A2 · Zeitplan: Balken anlegen, benennen, datieren', 'Alles ohne Rechtsklick: Überfahren zeigt, was geht. Gezeigt in Z1, gilt gleich in Z2 und Z3.', S, 'flow-a2-bar') + flowA2b(withBar, s0, e3, e4, fx, fy);
}
function flowA2b(withBar, s0, e3, e4, fx, fy) {
	const S = [];
	S.push({ spec: zcrop(withPlan(withBar(e3), (c, L) => { const b = selBar(c, L, 'Visuelles Design'); pointer(c, b.x + b.w + 6, b.y + b.h / 2 + 2); icon(c, 'arrows-horizontal', b.x + b.w + 14, b.y + b.h / 2 + 12, 20 / c.Z, INK); plakette(c, b.x + b.w + 4, b.y - 4, `Ende ${fmt(e3, false)}`); }), fx + 60, fy), cap: '<b>Dauer ändern.</b> Den rechten Griff fassen; der Zeiger wird zum Doppelpfeil.' });
	S.push({ spec: zcrop(withPlan(withBar(e4), (c, L) => { const b = selBar(c, L, 'Visuelles Design'); pointer(c, b.x + b.w + 6, b.y + b.h / 2 + 2); plakette(c, b.x + b.w + 4, b.y - 4, `bis ${fmt(e4, false)} · ${durTxt(s0, e4)} (+1)`); }), fx + 60, fy), cap: '<b>Ziehen.</b> Die Plakette zählt mit: neues Ende, neue Dauer, Unterschied.' });
	{ const fn = withPlan(withBar(e4), (c, L) => selBar(c, L, 'Visuelles Design')); const sp = zcrop(fn, fx + 60, fy + 40); const b = findBar(planLayout(withBar(e4), ZF, { edit: true }), 'Visuelles Design');
		sp.draw = both(fn, screen(c => { c.save(); c.translate(-150, 0); const [sx, sy] = toScr(sp, b.x, b.y); ctxbar(c, sx - 40, sy - 70, [{ f: 'Start', v: fmt(s0), i: 'calendar-blank', w: 158 }, { f: 'Dauer', v: '4 Wochen', w: 112, focus: true }]); c.restore(); }));
		S.push({ spec: sp, cap: '<b>Oder tippen.</b> „4 Wochen“ ins Feld Dauer; das Ende rechnet sich mit. Auch mit Tab und Pfeiltasten.' }); }
	/* Meilenstein */
	const md = D(2027, 3, 5), mx = LA.xOf(md + .5);
	{ const fn = withPlan(withBar(e3), null, { sel: 'plan' }); const sp = zcrop(fn, mx - 30, rowMid(1) - 40, { z: .8 });
		sp.draw = both(fn, screen(c => { const [sx, sy] = toScr(sp, 0, -40); const cb = ctxbar(c, 20, Math.max(8, sy - 70), planCtx({ ms: true })); pointer(c, cb.x + 4 + 60 + 9 + 100 + 60, Math.max(8, sy - 70) + 34); })); S.push({ spec: sp, cap: '<b>Meilenstein setzen.</b> Zeitplan auswählen, „Meilenstein“ in der Kontextleiste (oder Taste M).' }); }
	S.push({ spec: zcrop(withPlan(withBar(e3), (c, L) => { c.save(); c.setLineDash([4, 4]); c.strokeStyle = SEL; c.lineWidth = 1 / c.Z; c.beginPath(); c.moveTo(mx, 64); c.lineTo(mx, rowMid(1)); c.stroke(); c.restore(); ghostDiamond(c, mx, rowMid(1)); pointer(c, mx + 4, rowMid(1) + 6); plakette(c, mx, rowMid(1) - 14, `Fr, ${fmt(md)}`); }), mx, rowMid(1) - 20), cap: '<b>Klicken, wo er hin soll.</b> Die Raute folgt dem Zeiger und rastet auf Tage; die Plakette nennt das Datum.' });
	S.push({ spec: zcrop(withPlan((() => { const p = withBar(e3); p.rows[1].ms = [{ t: '', d: md }]; return p; })(), (c) => { editField(c, mx + 18, rowMid(1) - 22, 150, 28, 'Design-Abnahme'); txt(c, fmt(md, false), mx + 19, rowMid(1) + 18, 12, { color: MUTED }); }), mx + 60, rowMid(1) - 10), cap: '<b>Benennen.</b> Das Datum steht sichtbar daneben. Mit „Über alle Zeilen“ (Kontextleiste) wird er zur senkrechten Linie (Z-h).' });
	/* Zeile */
	const last = LA.rows[LA.rows.length - 1];
	S.push({ spec: zcrop(withPlan(withBar(e3), (c) => pointer(c, 60, LA.bodyBottom + 24), { hoverAdd: true }), 200, last.y + 70), cap: '<b>Zeile hinzufügen.</b> „+ Zeile“ steht beim Bearbeiten immer unter der letzten Zeile (heute heißt der Knopf „+ Bahn“).' });
	{ const p = withBar(e3); p.rows.push({ name: '', col: 'tuerkis', bars: [] }); S.push({ spec: zcrop(withPlan(p, (c, L) => { const R = L.rows[L.rows.length - 1]; editField(c, 30, R.y + R.h / 2 - 15, 136, 30, 'Nachbereitung'); }), 200, last.y + 100), cap: '<b>Benennen.</b> Neue Zeilen sind so hoch wie die anderen (80) und nehmen die nächste Farbe der Palette.' }); }
	return steps('A2 · Dauer ändern, Meilenstein, Zeile', '', S, 'flow-a2-more');
}
/* A3: Einheit Woche → Monat */
function flowA3() {
	const S = [];
	{ const fn = withPlan(PLAN, null, { chipOn: true }); const sp = zcrop(fn, 220, 120, { w: 440, h: 300 });
		sp.draw = both(fn, screen(c => { const [sx, sy] = toScr(sp, 168, 32); menu(c, sx - 200, sy + 22, [{ head: 'Einheit' }, { t: 'Tag' }, { t: 'Woche', on: true, check: true }, { t: 'Monat', hov: true }, { t: 'Quartal' }], { w: 200 }); pointer(c, sx - 120, sy + 22 + 36 + 44 * 2 + 20); }));
		S.push({ spec: sp, cap: '<b>Am Achsenkopf umschalten.</b> Der Knopf „Woche“ sitzt oben links im Zeitplan; neu ist „Quartal“ (Z-g).' }); }
	const PM = clone(PLAN); PM.unit = 'month'; PM.start = D(2027, 1, 1); PM.n = 5;
	{ const fn = c => { const L = drawPlan(c, PM, ZF, { edit: true }); return { W: L.W, H: L.H }; }; const sp = fit(fn, { w: 900 }); sp.draw = both(fn, screen(c => toast(c, 450, sp.h - 64, 'Einheit ist jetzt Monat. Alle Daten bleiben, nur der Maßstab ändert sich.'))); sp.h += 0;
		S.push({ spec: sp, cls: 'wide', cap: '<b>Danach.</b> Die Balken behalten ihre Tage und werden schmaler. Passt der Name nicht mehr hinein, steht er daneben; ist dort kein Platz, bleibt nur der Balken, der Name erscheint beim Überfahren.' }); }
	{ const fn = c => { const L = drawPlan(c, PM, ZF, { edit: true }); const b = findBar(L, 'Zielgruppen-Workshop'); pointer(c, b.x + b.w / 2, b.y + b.h / 2); plakette(c, b.x + b.w / 2, b.y - 2, 'Zielgruppen-Workshop · 18.–22. Jan.'); return { W: L.W, H: L.H }; };
		const L = planLayout(PM, ZF, { edit: true }), b = findBar(L, 'Zielgruppen-Workshop'); S.push({ spec: crop(fn, { w: 440, h: 300, z: 1.4, fx: b.x + 20, fy: b.y }), cap: '<b>Nichts rastet nachträglich um.</b> Erst wer einen Balken wieder zieht, rastet auf Monate; mit gedrückter Alt-Taste frei auf Tage. Zurück auf „Woche“ sieht alles aus wie vorher.' }); }
	return steps('A3 · Zeitplan: Einheit von Woche auf Monat', 'Frage aus §6: Was passiert mit den Balken? Antwort: nichts an ihren Daten.', S, 'flow-a3');
}
/* ── Zeitstrahl-Abläufe (Variante C1) ── */
const CH4 = (() => { const ch = clone(CHR); ch.events = ch.events.filter(e => e.t !== 'Mauerfall'); return ch; })();
const L4 = chronLayoutH(MC, CH4), xM = L4.xOf(yf(D(1989, 11, 9)));
function flowA4() {
	const S = [], fn = (ch, extra, o) => c => { const L = drawC1(c, ch, o); extra && extra(c, L); return { W: L.W, H: L.H }; };
	const ly = L4.lineY, LF = chronLayoutH(MC, CHR), pM = LF.pl.find(q => q.e.t === 'Mauerfall'), lyF = LF.lineY;
	S.push({ spec: crop(fn(CH4, c => { c.strokeStyle = SEL; c.lineWidth = 2 / c.Z; plusBtn(c, xM, ly); plakette(c, xM, ly - 14 / c.Z, '9. Nov. 1989'); pointer(c, xM + 6, ly + 6); plakette(c, xM, ly + 24, 'Klicken: Ereignis · Ziehen: Zeitraum', { below: true }); }), { w: 440, h: 300, z: 1, fx: xM - 20, fy: ly - 10 }), cap: '<b>Über die Linie fahren.</b> Ein „+“ folgt dem Zeiger auf der Linie, die Plakette nennt das Datum darunter.' });
	const dspec = () => crop(fn(CHR, null, { draft: 'Mauerfall' }), { w: 440, h: 360, z: 1, fx: pM.x + pM.w / 2, fy: pM.y + pM.h / 2 + 40 });
	S.push({ spec: dspec(), cap: '<b>Klicken.</b> Eine Karte öffnet sich dort, wo Platz ist, zum Tippen; oben ein Feld für ein Bild. Ein Foto hineinziehen genügt.' });
	{ const sp = dspec();
		sp.draw = both(sp.draw, screen(c => { c.fillStyle = 'rgba(25,27,29,.3)'; c.fillRect(0, 0, 440, 360); dialog(c, 20, 24, 400, 312, 'Bild auswählen'); txt(c, 'Dateien › Geschichte', 44, 76, 13, { color: MUTED, always: true });
			[['mauer', 'mauerfall-checkpoint-charlie.jpg', true], ['mond', 'mondlandung-aldrin.jpg']].forEach(([k, n, on], i) => { const x = 44 + i * 182, w = 168, h = 112; rr(c, x - 4, 92, w + 8, h + 46, 10); c.fillStyle = on ? '#e3eff6' : WHITE; c.fill(); if (on) { c.strokeStyle = SEL; c.lineWidth = 2; c.stroke(); } const iw = Math.min(w, h / IMGR[k]), ih = iw * IMGR[k]; picture(c, k, x + (w - iw) / 2, 96 + (h - ih) / 2, iw, ih, 4); txt(c, n, x + 4, 92 + h + 24, 12, { always: true, maxW: w - 8 }); });
			rr(c, 292, 280, 108, 40, 20); c.fillStyle = SEL; c.fill(); txt(c, 'Auswählen', 346, 300, 14, { wt: 700, color: WHITE, align: 'center', always: true }); pointer(c, 340, 302); }));
		S.push({ spec: sp, cap: '<b>„Aus Dateien“.</b> Der Nextcloud-Dateiwähler; Hochladen geht genauso.' }); }
	{ const f2 = fn(CHR, null, { sel: 'Mauerfall' }); const sp = crop(f2, { w: 440, h: 360, z: .8, fx: pM.x + pM.w / 2, fy: pM.y + pM.h / 2 + 30 });
		sp.draw = both(f2, screen(c => { const [, sy] = toScr(sp, pM.x, pM.y); ctxbar(c, 8, Math.max(8, sy - 70), [{ f: 'Datum', v: '9. Nov. 1989', i: 'calendar-blank', w: 150 }, { chip: 'Großes Ereignis', caret: true }, { i: 'image', on: true }, { i: 'dots-three' }]); }));
		S.push({ spec: sp, cap: '<b>Fertig.</b> Mit Bild wird die Karte zur Bildkarte; „Großes Ereignis“ hebt sie hervor. Datum ändern: Feld oder Punkt entlang der Linie ziehen.' }); }
	S.push({ spec: crop(fn(CH4, c => { const g = { x: pM.x, y: pM.y - lyF + ly, w: pM.w, h: pM.h }; rr(c, g.x, g.y, g.w, g.h, 8); c.fillStyle = 'rgba(0,103,158,.06)'; c.fill(); c.setLineDash([5 / c.Z, 4 / c.Z]); c.strokeStyle = SEL; c.lineWidth = 1.5 / c.Z; c.stroke(); c.beginPath(); c.moveTo(xM, g.y + g.h); c.lineTo(xM, ly); c.stroke(); c.setLineDash([]); plusBtn(c, xM, ly); plakette(c, xM, ly - 14 / c.Z, '9. Nov. 1989'); const z = c.Z, fx = g.x + g.w / 2 - 70 / z, fy = g.y + g.h / 2; rr(c, fx, fy, 150 / z, 30 / z, 6 / z); c.fillStyle = WHITE; c.fill(); c.strokeStyle = '#8a8c8e'; c.lineWidth = 1 / z; c.stroke(); icon(c, 'image', fx + 8 / z, fy + 6 / z, 18 / z, INK); txt(c, 'mauerfall.jpg', fx + 32 / z, fy + 15 / z, 12 / z, { always: true }); pointer(c, fx + 20 / z, fy + 20 / z); }), { w: 440, h: 360, z: 1, fx: pM.x + pM.w / 2, fy: pM.y - lyF + ly + pM.h / 2 + 40 }), cap: '<b>Oder: Foto auf die Linie ziehen.</b> Aus dem Dateimanager oder der Nextcloud-Seitenleiste. Der Umriss zeigt, wo die Bildkarte landet.' });
	return steps('A4 · Zeitstrahl: Ereignis mit Bild und Datum, ohne Rechtsklick', 'Klicken auf die Linie = Ereignis. Gleiches Muster auf dem Tablet mit Stift (A7).', S, 'flow-a4');
}
function flowA5() {
	const S = [], CH5 = clone(CHR); CH5.periods = CH5.periods.filter(p => p.t !== 'Teilung');
	const L = chronLayoutH(MC, CH5), ly = L.lineY, a = L.xOf(1949.39), b = L.xOf(1990.75), fn = (ch, extra) => c => { const r = drawC1(c, ch); extra && extra(c, r); return r; };
	const spec = extra => crop(fn(CH5, extra), { w: 900, h: 320, z: 1, fx: (a + b) / 2, fy: ly + 10 });
	S.push({ spec: spec(c => { rr(c, a, ly - 14, b - a, 28, 6); c.fillStyle = 'rgba(0,103,158,.12)'; c.fill(); c.setLineDash([5 / c.Z, 4 / c.Z]); c.strokeStyle = SEL; c.lineWidth = 1.5 / c.Z; c.stroke(); c.setLineDash([]); trail(c, [a, ly], [b, ly]); pointer(c, b, ly + 2); plakette(c, (a + b) / 2, ly - 18, '23. Mai 1949 – 3. Okt. 1990 · 41 Jahre'); }), cls: 'wide', cap: '<b>Entlang der Linie ziehen.</b> Eine Fläche wächst mit; die Plakette nennt Anfang, Ende und Länge. Rastet auf die Einheit (Jahr), Alt = frei.' });
	S.push({ spec: crop(fn(CH5, c => { rr(c, a, ly - 14, b - a, 28, 6); c.fillStyle = PAL.grau[1]; c.fill(); editField(c, a + 8, ly - 12, 160, 24, 'Teilung', { size: 13 }); }), { w: 440, h: 300, z: 1, fx: a + 150, fy: ly }), cap: '<b>Loslassen und benennen.</b> Die Epoche liegt auf der Linie, nicht darunter; sie verdeckt keine Jahreszahlen mehr.' });
	{ const f2 = fn(CHR, (c, r) => { selection(c, a, r.lineY - 14, b - a, 28, { r: 6, handles: [[a - 4, r.lineY], [b + 4, r.lineY]] }); }), sp = crop(f2, { w: 440, h: 300, z: .9, fx: a + 170, fy: ly });
		sp.draw = both(f2, screen(c => ctxbar(c, 8, 40, [{ f: 'Von', v: '23. Mai 1949', i: 'calendar-blank', w: 140 }, { f: 'Bis', v: '3. Okt. 1990', i: 'calendar-blank', w: 136 }, { sw: 'tuerkis' }, { i: 'dots-three' }]))); S.push({ spec: sp, cap: '<b>Feinschliff.</b> Farbe aus der Palette; „Auf der Linie“ oder „Als Klammer“ (für Überlappendes wie den Kalten Krieg) im Menü „…“. Ein „Bis“ vor dem „Von“ wird nicht verworfen, sondern getauscht.' }); }
	return steps('A5 · Zeitstrahl: Zeitraum aufziehen und benennen', '', S, 'flow-a5');
}
/* A6: 15 Ereignisse in 20 Jahren, 5 davon 1989 */
const DENSE = makeDense();
function drawCompact(c, CH, o = {}) {
	/* Kleiner Zoom: Karten werden zu Punkten; was auf dem Bildschirm näher als 28 px liegt, wird zu einer Zahl zusammengefasst */
	const ppy = o.ppy || 64, pad = 48, W = pad * 2 + (CH.to - CH.from) * ppy, H = 300, ly = 190, xOf = t => pad + (t - CH.from) * ppy;
	frame(c, { x: 0, y: 0, w: W, h: H, title: CH.title });
	c.fillStyle = LINE; c.fillRect(xOf(CH.from), ly - 3, xOf(CH.to) - xOf(CH.from), 6);
	CH.periods.filter(p => !p.lvl).forEach(p => { const a = xOf(p.a), b = xOf(p.b); rr(c, a, ly - 14, b - a, 28, 6); c.fillStyle = PAL[p.col][1]; c.fill(); if ((b - a) * c.Z > tw(c, p.t, 12, 700) + 16) hint(c, a + 8 / c.Z, ly + .5 / c.Z, p.t, { color: WHITE, wt: 700, size: 12 }); });
	for (let y = Math.ceil(CH.from / (o.step || 5)) * (o.step || 5); y <= CH.to; y += o.step || 5) hint(c, xOf(y), ly + 34 / c.Z, String(y), { align: 'center', wt: 700, color: INK });
	const ev = [...CH.events].sort((a, b) => a.d - b.d).map(e => ({ e, x: xOf(yf(e.d)) })), groups = [];
	ev.forEach(q => { const g = groups[groups.length - 1]; if (g && (q.x - g[0].x) * c.Z < 28) g.push(q); else groups.push([q]); });
	let flip = false;
	groups.forEach(g => {
		const x = (g[0].x + g[g.length - 1].x) / 2, z = c.Z;
		if (g.length === 1) { const e = g[0].e, col = PAL[CATS[e.cat].col][1]; c.beginPath(); c.arc(x, ly, 7 / z, 0, 7); c.fillStyle = WHITE; c.fill(); c.strokeStyle = col; c.lineWidth = 3 / z; c.stroke(); flip = !flip; c.save(); c.translate(x, ly - 20 / z); c.rotate(-Math.PI / 4); hint(c, 0, 0, e.t, { color: INK, size: 12 }); c.restore(); return; }
		c.beginPath(); c.arc(x, ly, 17 / z, 0, 7); c.fillStyle = INK; c.fill(); c.strokeStyle = WHITE; c.lineWidth = 2 / z; c.stroke(); hint(c, x, ly + .5 / z, String(g.length), { align: 'center', wt: 700, color: WHITE, size: 14 });
		if (o.hover && g.length >= 5) { const p = plakette(c, x, ly - 22 / z, `${DT(g[0].e.d).getUTCFullYear()} · ${g.length} Ereignisse · klicken zum Auffächern`); void p; pointer(c, x + 4 / z, ly + 4 / z); }
	});
	return { W, H };
}
function flowA6() {
	const S = [];
	S.push({ spec: fit(c => drawC0(c, DENSE), { w: 1360, top: 0 }), cls: 'full', cap: '<b>Heute (C0).</b> Fünf Karten im Jahr 1989 liegen übereinander, nichts ist lesbar.' });
	S.push({ spec: fit(c => drawC1(c, DENSE, { ppy: 64 }), { w: 1360 }), cls: 'full', cap: '<b>C1 bei normalem Zoom.</b> Karten weichen in Etagen aus, oben und unten; Punkte brauchen wenig Platz. Wichtiges („Mauerfall“) ist groß. Der Stiel bleibt immer am Punkt.' });
	S.push({ spec: fit(c => drawCompact(c, DENSE, { hover: true }), { w: 670, z: .42 }), cls: 'half', cap: '<b>Weit herausgezoomt.</b> Karten werden zu Punkten; was enger als 28 px liegt, wird zu einer Zahl. Überfahren nennt Jahr und Anzahl.' });
	{ const L = chronLayoutH(MC, DENSE, { ppy: 64 }), x = L.xOf(1989.6); S.push({ spec: crop(c => drawC1(c, DENSE, { ppy: 64 }), { w: 670, h: 420, z: .75, fx: x + 40, fy: L.lineY - 160 }), cls: 'half', cap: '<b>Klick auf die Zahl.</b> Der Zoom fährt auf 1989, die Karten fächern sich auf. Rückgängig mit „Zurück zur Übersicht“ oder Esc.' }); }
	return steps('A6 · Zeitstrahl: 15 Ereignisse in 20 Jahren, 5 davon 1989', 'Beispiel „Deutschland 1980–2000“, echte Daten.', S, 'flow-a6');
}
/* A7: Tablet mit Stift (Samsung, Chrome): Stift bearbeitet, Finger schwenkt */
function flowA7() {
	const S = [], s0 = D(2027, 2, 8), fx = LA.xOf(s0) + 120, fy = rowMid(1) - 30, T = { touch: true };
	S.push({ spec: zcrop(withPlan(P2, (c, L) => { const g = ghostBar(c, L, 1, s0, s0 + 4, { plus: false, touch: true }); pillBtn(c, g.x + g.w / 2, g.y - 54 / c.Z, 'Balken hier', { i: 'plus', touch: true, align: 'center', solid: true }); pointer(c, g.x + 30, g.y + 24, 'pen'); }), fx, fy, { w: 440, h: 300 }), cap: '<b>Mit dem Stift tippen.</b> Auf einer leeren Stelle erscheinen der blasse Balken und ein Knopf „Balken hier“ (44 hoch). Stift ziehen legt ihn gleich in der richtigen Länge an.' });
	{ const p = clone(P2); p.rows[1].bars.push({ t: 'Visuelles Design', s: s0, e: D(2027, 3, 5) }); const L = planLayout(p, ZF, { edit: true }), b = findBar(L, 'Visuelles Design'); const fn = withPlan(p, (c, LL) => { const bb = selBar(c, LL, 'Visuelles Design', T); pointer(c, bb.x + bb.w + 4, bb.y + bb.h / 2, 'pen'); plakette(c, bb.x + bb.w + 4, bb.y - 6, `bis ${fmt(D(2027, 3, 5), false)} · 4 Wochen`); }); const sp = zcrop(fn, b.x + 160, b.y + 30);
		sp.draw = both(fn, screen(c => ctxbar(c, 8, 12, [{ f: 'Start', v: '8. Feb. 2027', i: 'calendar-blank', w: 150 }, { f: 'Ende', v: '5. März 2027', i: 'calendar-blank', w: 150 }, { i: 'dots-three' }], T))); S.push({ spec: sp, cap: '<b>Griffe sind größer.</b> 16 px statt 12, Trefferfläche 44. Die Kontextleiste ist 52 hoch.' }); }
	S.push({ spec: zcrop(withPlan(PLAN, c => { const z = c.Z, x = 520, y = 260; pointer(c, x, y, 'finger'); pointer(c, x + 120, y + 30, 'finger'); trail(c, [x - 90, y], [x, y]); trail(c, [x + 30, y + 30], [x + 120, y + 30]); hint(c, x - 60, y + 120 / z, 'Ein Finger schwenkt, zwei zoomen', { color: INK, wt: 700 }); }), 560, 300, { z: .7 }), cap: '<b>Der Finger bearbeitet nie.</b> Schwenken und Zoomen mit Fingern, Bearbeiten mit dem Stift; so kann die Hand aufliegen.' });
	const ly = L4.lineY;
	S.push({ spec: crop(c => { const r = drawC1(c, CH4); pointer(c, xM, ly, 'pen'); const z = c.Z; pillBtn(c, xM - 6 / z, ly - 70 / z, 'Ereignis · 9. Nov. 1989', { i: 'plus', touch: true, align: 'center', solid: true }); pillBtn(c, xM - 6 / z, ly + 30 / z, 'Zeitraum ab hier', { i: 'plus', touch: true, align: 'center' }); c.beginPath(); c.arc(xM, ly, 8, 0, 7); c.fillStyle = WHITE; c.fill(); c.strokeStyle = SEL; c.lineWidth = 2 / z; c.stroke(); return r; }, { w: 440, h: 300, z: 1, fx: xM, fy: ly }), cap: '<b>Zeitstrahl: Stift tippt auf die Linie.</b> Zwei Knöpfe: Ereignis an diesem Datum oder Zeitraum ab hier (danach das Ende antippen).' });
	{ const f = c => { const r = drawC1(c, CHR, { sel: 'Mauerfall' }); return r; }, L = chronLayoutH(MC, CHR), p = L.pl.find(q => q.e.t === 'Mauerfall'); const sp = crop(f, { w: 440, h: 300, z: .6, fx: p.x + 100, fy: p.y + 40 });
		sp.draw = both(f, screen(c => { const cb = ctxbar(c, 8, 8, [{ f: 'Datum', v: '9. Nov. 1989', i: 'calendar-blank', w: 160, focus: true }, { i: 'image' }, { i: 'dots-three' }], T); calPop(c, 20, 8 + cb.h + 6, 1989, 11, D(1989, 11, 9), D(1989, 11, 9), T); }));
		S.push({ spec: sp, cap: '<b>Datum mit dem Stift.</b> Der Datumswähler hat 44er Felder; Jahr und Monat lassen sich auch tippen.' }); }
	return steps('A7 · Tablet mit Stift: A2 und A4 ohne Maus und ohne langes Drücken', 'Android-Tablet, Samsung, Chrome. Kein Schritt braucht langes Drücken.', S, 'flow-a7');
}
/* A8: Telefon 390 × 844, nur ansehen */
const CH10 = (() => { const ch = clone(CHR); ch.events.push({ t: 'VW Käfer Nr. 1 000 000', d: D(1955, 8, 5), cat: 'gesellschaft', k: 'card', i: 'star' }, { t: 'Farbfernsehen startet', d: D(1967, 8, 25), cat: 'technik', k: 'point', i: 'lightbulb' }); ch.title = 'Deutsche Geschichte nach 1945'; return ch; })();
function phone(scroll, sheet) {
	return { w: 390, h: 844, z: 1, ox: 0, oy: 0, label: '', draw: c => {
		c.save(); c.translate(16, 120 - scroll); drawC3(c, CH10, { w: 358, bare: true }); c.restore();
		/* Kopf */
		c.fillStyle = WHITE; c.fillRect(0, 0, 390, 104); c.fillStyle = HAIR; c.fillRect(0, 104, 390, 1);
		txt(c, '9:41', 24, 22, 14, { wt: 700, always: true }); icon(c, 'arrow-left', 16, 48, 24); txt(c, 'Deutsche Geschichte nach 1945', 52, 60, 16, { wt: 700, always: true, maxW: 300 });
		rr(c, 52, 76, 108, 22, 11); c.fillStyle = '#ededeb'; c.fill(); icon(c, 'eye', 60, 80, 14, INK); txt(c, 'Nur ansehen', 80, 87, 12, { always: true });
		txt(c, '10 Ereignisse · 1945–2025', 172, 87, 12, { color: MUTED, always: true });
		/* Fuß: Ansicht wechseln */
		island(c, 95, 772, 200, 52, 26); rr(c, 99, 776, 96, 44, 22); c.fillStyle = SEL; c.fill(); txt(c, 'Liste', 147, 798, 14, { wt: 700, color: WHITE, align: 'center', always: true }); txt(c, 'Linie', 243, 798, 14, { align: 'center', always: true });
		if (sheet) { c.fillStyle = 'rgba(25,27,29,.35)'; c.fillRect(0, 0, 390, 844); const y = 300; c.save(); c.shadowColor = 'rgba(0,0,0,.2)'; c.shadowBlur = 20; rr(c, 0, y, 390, 600, 16); c.fillStyle = WHITE; c.fill(); c.restore(); rr(c, 175, y + 8, 40, 4, 2); c.fillStyle = HAIR; c.fill();
			const iw = 358, ih = Math.round(iw * IMGR.mauer); picture(c, 'mauer', 16, y + 24, iw, ih, 8); txt(c, 'Bild: Bundesarchiv, Bild 183-1989-1110-018, Klaus Oberst, CC BY-SA 3.0 DE', 16, y + 34 + ih, 10, { color: MUTED, always: true, maxW: 358 });
			icon(c, 'wall', 16, y + ih + 52, 18, PAL.koralle[1]); txt(c, 'Politik · 9. Nov. 1989', 40, y + ih + 61, 13, { color: MUTED, always: true });
			txt(c, 'Mauerfall', 16, y + ih + 94, 26, { wt: 700, always: true });
			drawText(c, 'In der Nacht öffnen sich die Grenzübergänge in Berlin, auch am Checkpoint Charlie.', { x: 16, y: y + ih + 114, w: 358, h: 60 }, { size: 16, align: 'left', valign: 'top', fixed: true, lh: 1.35 });
			icon(c, 'link-simple', 16, y + ih + 182, 18, SEL); txt(c, 'Quelle öffnen', 40, y + ih + 191, 15, { color: SEL, wt: 700, always: true }); }
	} };
}
function flowA8() {
	return steps('A8 · Telefon: Zeitstrahl mit 10 Ereignissen ansehen', 'Auf dem Telefon zeigt Knorke den Zeitstrahl senkrecht (C3), egal welche Variante auf dem Board gilt. Nur ansehen; Bilder in voller Breite.', [
		{ spec: phone(0), cls: 'phone', cap: '<b>Öffnen.</b> Oben 1945, die Zeit läuft nach unten. Epochen als farbiger Abschnitt der Linie.' },
		{ spec: phone(1040), cls: 'phone', cap: '<b>Wischen.</b> Lücken über 8 Jahre sind gestaucht und beschriftet.' },
		{ spec: phone(1040, true), cls: 'phone', cap: '<b>Antippen.</b> Die Karte öffnet sich als Blatt von unten, mit Bild, Text und Quelle.' },
	], 'flow-a8');
}
Object.assign(window, { flowA2, flowA3, flowA4, flowA5, flowA6, flowA7, flowA8, editField, ghostDiamond, calPop, steps, clone, drawCompact, DENSE, CH10, phone });
