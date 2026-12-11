/* Runde 6b · Projektplan: Was passiert am Rand? R1 Anschlag, R2 Plan wächst mit, R3 Angebot am Rand.
   Grundlage ist Z1 aus Runde 6. Neu: Zeile mit zweiter Bahn (r.lanes), Meilenstein „über alle Zeilen“ mit Namen in der Achse. */
const _planLayout0 = planLayout;
planLayout = function (P, v, o = {}) {
	const L = _planLayout0(P, v, o);
	L.rows.forEach(R => { if (R.r.lanes) L.bars.filter(b => b.r === R.r).forEach(b => { b.y = R.y + 16 + (b.b.lane || 0) * 56; }); });
	L.bars.forEach(b => { const nx = [...L.bars.filter(q => q.r === b.r && q.y === b.y && q.x > b.x).map(q => q.x), ...L.ms.filter(m => m.r === b.r && m.x > b.x + b.w && !m.m.all).map(m => m.x - 16)]; b.nextX = Math.min(L.W - 6, ...nx); });
	return L;
};
const _drawMs0 = drawMs;
drawMs = function (c, m, v, L, o) {
	if (!(o.msHead && m.m.all) || o.flat) return _drawMs0(c, m, v, L, o);
	const { x, y } = m, s = 11, t = `${m.m.t} · ${fmt(m.m.d, false)}`, pw = tw(c, t, 12, 700) + 20, px = Math.min(L.W - 6 - pw, x - pw / 2);
	c.save(); c.setLineDash([6, 5]); c.strokeStyle = INK; c.lineWidth = 1.5; c.beginPath(); c.moveTo(x, 26); c.lineTo(x, L.bodyBottom); c.stroke(); c.restore();
	c.beginPath(); c.moveTo(x, y - s); c.lineTo(x + s, y); c.lineTo(x, y + s); c.lineTo(x - s, y); c.closePath(); c.fillStyle = INK; c.fill(); c.strokeStyle = WHITE; c.lineWidth = 2; c.stroke();
	rr(c, px, 5, pw, 20, 10); c.fillStyle = INK; c.fill(); txt(c, t, px + 10, 15.5, 12, { wt: 700, color: WHITE });
};

const RZ = .8, RW = 325, RH = 250, RV = 'Z1';
/* Plan-Kopie mit verschobenem Balken: mv(P, 'Nutzertests', { s, e, row, lane }) */
function mvBar(P, t, o) {
	const p = clone(P); let bar, from;
	p.rows.forEach(r => { const i = r.bars.findIndex(b => b.t === t); if (i >= 0) { bar = r.bars.splice(i, 1)[0]; from = r; } });
	Object.assign(bar, o.s != null ? { s: o.s, e: o.e } : {}); if (o.lane != null) bar.lane = o.lane;
	(o.row != null ? p.rows[o.row] : from).bars.push(bar); return p;
}
const withLanes = (p, ri) => { p.rows[ri].lanes = 2; p.rows[ri].h = 136; return p; };
const addNewRow = p => { p.rows.push({ name: 'Neue Zeile', col: 'indigo', bars: [] }); return p; };
function planTile(P, extra, fx, fy, o = {}) {
	const fn = c => { const L = drawPlan(c, P, RV, { edit: true, msHead: true, ...(o.plan || {}) }); extra && extra(c, L); return { W: L.W, H: L.H }; };
	const sp = crop(fn, { w: o.w || RW, h: o.h || RH, z: o.z || RZ, fx, fy, label: o.label });
	if (o.scr) sp.draw = both(fn, screen(c => o.scr(c, sp)));
	return sp;
}
/* gezogener Balken: angehoben, ausgewählt; Ursprung gestrichelt */
function lift(c, L, t) {
	const b = findBar(L, t);
	withShadow(c, { y: 8, blur: 18, a: .22 }, () => { rr(c, b.x, b.y, b.w, b.h, 8); c.fillStyle = PAL[b.r.col][0]; c.fill(); });
	drawBar(c, b, RV, {}); selection(c, b.x, b.y, b.w, b.h, { r: 8, handles: [[b.x - 4, b.y + b.h / 2], [b.x + b.w + 4, b.y + b.h / 2]] }); return b;
}
function origin(c, r) { rr(c, r.x, r.y, r.w, r.h, 8); c.setLineDash([5 / c.Z, 4 / c.Z]); c.strokeStyle = SEL; c.lineWidth = 1.5 / c.Z; c.stroke(); c.setLineDash([]); }
const rectOf = (P, t) => { const L = planLayout(P, RV, { edit: true }); const b = findBar(L, t); return { x: b.x, y: b.y, w: b.w, h: b.h }; };
/* Anschlag am Rand: kräftige Linie, so hoch wie die Zeile */
function stop(c, x, y0, y1) { c.fillStyle = INK; c.fillRect(x - 2, y0 + 6, 4, y1 - y0 - 12); }
/* Warn-Plakette (Koralle kräftig, weiß 5,09 : 1) */
function warnPlak(c, x, y, t, o = {}) { const z = c.Z, s = 13 / z; font(c, s, 700); const w = c.measureText(t).width + 46 / z, h = 28 / z, bx = o.align === 'left' ? x : x - w / 2, by = y - h - 8 / z; rr(c, bx, by, w, h, 8 / z); c.fillStyle = PAL.koralle[1]; c.fill(); icon(c, 'warning', bx + 8 / z, by + 5 / z, 18 / z, WHITE); txt(c, t, bx + 32 / z, by + h / 2 + .5 / z, s, { wt: 700, color: WHITE, always: true }); }
/* Ablagefläche (R3): gestrichelt in der Hauptfarbe, beim Überfahren kräftiger */
function zone(c, x, y, w, h, label, on) {
	const z = c.Z; rr(c, x, y, w, h, 8); c.fillStyle = on ? 'rgba(0,103,158,.16)' : 'rgba(0,103,158,.06)'; c.fill(); c.setLineDash([6 / z, 4 / z]); c.strokeStyle = SEL; c.lineWidth = (on ? 2 : 1.5) / z; c.stroke(); c.setLineDash([]);
	const s = 13 / z; font(c, s, 700); const tw2 = c.measureText(label).width + 40 / z, ph = 28 / z, cx = x + w / 2, cy = y + h / 2;
	rr(c, cx - tw2 / 2, cy - ph / 2, tw2, ph, ph / 2); c.fillStyle = on ? SEL : WHITE; c.fill(); icon(c, 'plus', cx - tw2 / 2 + 10 / z, cy - 8 / z, 16 / z, on ? WHITE : SEL); txt(c, label, cx - tw2 / 2 + 30 / z, cy + .5 / z, s, { wt: 700, color: on ? WHITE : SEL, always: true });
}
function vZone(c, x, y, w, h, label, on) {
	/* hohe, schmale Fläche: Beschriftung quer */
	const z = c.Z; rr(c, x, y, w, h, 8); c.fillStyle = on ? 'rgba(0,103,158,.16)' : 'rgba(0,103,158,.06)'; c.fill(); c.setLineDash([6 / z, 4 / z]); c.strokeStyle = SEL; c.lineWidth = (on ? 2 : 1.5) / z; c.stroke(); c.setLineDash([]);
	plusBtn(c, x + w / 2, y + 26 / z, on ? {} : { color: SEL });
	c.save(); c.translate(x + w / 2, y + 52 / z); c.rotate(Math.PI / 2); txt(c, label, 0, 0, 13 / z, { wt: 700, color: SEL, always: true }); c.restore();
}
const miniCtx = (s, e, o = {}) => [{ f: 'Start', v: fmt(s), i: 'calendar-blank', w: 124 }, { f: 'Ende', v: fmt(e), i: 'calendar-blank', w: 124, focus: o.focusE }, { i: 'dots-three', on: o.menu }];
const ctxAt = (s, e, o = {}) => (c, sp) => ctxbar(c, 8, 8, miniCtx(s, e, o));
const newWeek = (c, L, i) => { const x = L.left + i * L.U; c.fillStyle = 'rgba(0,103,158,.08)'; c.fillRect(x, 0, L.U, L.bodyBottom); c.setLineDash([5, 4]); c.strokeStyle = SEL; c.lineWidth = 1.5; c.beginPath(); c.moveTo(i ? x : x + L.U, 0); c.lineTo(i ? x : x + L.U, L.bodyBottom); c.stroke(); c.setLineDash([]); };

/* ── Szenarien: jede Variante, je 3 Schritte ── */
const M = (m, d) => D(2027, m, d);
const RX = { right: [1050, 360], below: [960, 440], left: [230, 150], over: [960, 380], out: [960, 430] };
function rScen(v, key) {
	const S = [], cap = (t, s) => ({ t, s });
	const P = P6, push = (spec, c2) => S.push({ spec, cap: c2 });
	if (key === 'below') {
		const t = 'Schulung Redaktion', o0 = rectOf(P, t), [fx, fy] = RX.below;
		const s1 = planTile(P, (c, L) => { const b = lift(c, L, t); pointer(c, 960, 462); plakette(c, b.x + b.w / 2, b.y, 'Launch · 1.–19. März'); }, fx, fy);
		if (v === 'R3') push(planTile(P, (c, L) => { zone(c, 0, L.bodyBottom + 4, L.W, 72, 'Neue Zeile: hier ablegen'); const b = lift(c, L, t); pointer(c, 960, 462); plakette(c, b.x + b.w / 2, b.y, 'Launch · 1.–19. März'); }, fx, fy), '<b>Am unteren Rand</b> erscheint eine Ablagefläche für eine neue Zeile. Der Balken bleibt noch in „Launch“.');
		else push(s1, '<b>Nach unten ziehen.</b> Der Balken liegt in der letzten Zeile „Launch“, der Zeiger erreicht den unteren Rand.');
		if (v === 'R1') {
			push(planTile(P, (c, L) => { const b = lift(c, L, t); trail(c, [960, 440], [960, 560]); pointer(c, 960, 560); plakette(c, b.x + b.w / 2, b.y, 'Letzte Zeile · Launch'); }, fx, fy + 30, { plan: { hoverAdd: true } }), '<b>Weiter nach unten:</b> Der Balken bleibt in „Launch“, nur der Zeiger geht weiter. „+ Zeile“ leuchtet als Hinweis auf.');
			push(planTile(P, (c, L) => { const b = findBar(L, t); selection(c, b.x, b.y, b.w, b.h, { r: 8, handles: [[b.x - 4, b.y + b.h / 2], [b.x + b.w + 4, b.y + b.h / 2]] }); }, fx, fy, { scr: ctxAt(M(3, 1), M(3, 19)) }), '<b>Loslassen:</b> nichts geändert, der Balken bleibt im Plan. Eine neue Zeile gibt es nur über „+ Zeile“.');
		} else {
			const P2 = mvBar(addNewRow(clone(P)), t, { row: 5 });
			const s2 = (on) => planTile(P2, (c, L) => { const R = L.rows[5]; c.fillStyle = 'rgba(0,103,158,.06)'; c.fillRect(0, R.y, L.W, R.h); if (v === 'R3') zone(c, 0, R.y + 2, L.W, R.h - 4, 'Neue Zeile: hier ablegen', true); origin(c, o0); const b = lift(c, L, t); pointer(c, 960, R.y + 50); plakette(c, b.x + b.w / 2, b.y, v === 'R3' ? 'Loslassen: neue Zeile · 1.–19. März' : 'Neue Zeile · 1.–19. März'); void on; }, fx, fy + 50);
			push(s2(), v === 'R2' ? '<b>Unter die letzte Zeile:</b> Sofort entsteht eine neue Zeile (nächste Palettenfarbe), der Balken rutscht hinein. Zurückziehen nimmt sie wieder weg.' : '<b>Über der Fläche:</b> Sie wird kräftig, die Plakette sagt, was beim Loslassen passiert. Außerhalb der Fläche bleibt der Balken in „Launch“.');
			push(planTile(P2, (c, L) => { const R = L.rows[5]; editField(c, 30, R.y + 24, 136, 32, 'Neue Zeile'); const b = findBar(L, t); selection(c, b.x, b.y, b.w, b.h, { r: 8 }); }, 300, fy + 50, { w: RW, z: .7 }), '<b>Loslassen:</b> Die Zeile heißt „Neue Zeile“, ihr Name ist gleich zum Tippen bereit. Daten unverändert: 1.–19. März.');
		}
	}
	if (key === 'right') {
		const t = 'Schulung Redaktion', o0 = rectOf(P, t), [fx, fy] = RX.right, P1 = mvBar(P, t, { s: M(3, 8), e: M(3, 26) });
		push(planTile(P1, (c, L) => { origin(c, o0); const b = lift(c, L, t); pointer(c, b.x + 100, b.y + 30); plakette(c, b.x + b.w / 2, b.y, '8.–26. März · 3 Wochen'); if (v === 'R3') vZone(c, L.W + 12, 0, 64, L.bodyBottom, '1 Woche anhängen'); }, fx, fy), v === 'R3' ? '<b>Nach rechts ziehen.</b> Stößt der Balken ans Ende, erscheint rechts außen eine schmale Fläche „1 Woche anhängen“.' : '<b>Nach rechts ziehen.</b> Der Balken erreicht das Ende der Achse (26. März).');
		if (v === 'R1') {
			push(planTile(P1, (c, L) => { const b = lift(c, L, t); stop(c, L.W, b.y - 16, b.y + b.h + 16); trail(c, [b.x + 100, b.y + 30], [L.W + 90, b.y + 30]); pointer(c, L.W + 90, b.y + 30); plakette(c, b.x + b.w / 2, b.y, 'Planende · 8.–26. März'); }, fx + 40, fy), '<b>Weiter nach rechts:</b> Der Balken stoppt am Anschlag, der Zeiger geht allein weiter. Die Plakette sagt „Planende“.');
			push(planTile(P1, (c, L) => { const b = findBar(L, t); selection(c, b.x, b.y, b.w, b.h, { r: 8 }); }, fx, fy, { scr: ctxAt(M(3, 8), M(3, 26)) }), '<b>Loslassen:</b> 8.–26. März. Länger wird der Plan nur bewusst: rechten Rand des Plans ziehen oder Länge im Menü „⋯“ des Plans.');
		} else {
			const P2 = mvBar(Object.assign(clone(P), { n: 13 }), t, { s: M(3, 15), e: M(4, 2) });
			push(planTile(P2, (c, L) => { newWeek(c, L, 12); if (v === 'R3') vZone(c, L.left + 12 * L.U + 6, 6, L.U - 12, L.bodyBottom - 12, '1 Woche anhängen', true); const b = lift(c, L, t); pointer(c, b.x + b.w - 30, b.y + 30); plakette(c, b.x + b.w / 2, b.y, v === 'R2' ? '15. März – 2. Apr. · Plan +1 Woche' : 'Loslassen: Plan +1 Woche'); }, fx + 70, fy), v === 'R2' ? '<b>Über das Ende hinaus:</b> Der Plan wächst sofort um eine Woche (getönt), der Balken geht mit. Zurückziehen nimmt die Woche wieder weg.' : '<b>Auf die Fläche:</b> Sie wird zur neuen Woche, die Plakette nennt die Folge. Wer daneben loslässt, behält 8.–26. März.');
			push(planTile(P2, (c, L) => { const b = findBar(L, t); selection(c, b.x, b.y, b.w, b.h, { r: 8 }); }, fx + 70, fy, { scr: c => toast(c, RW / 2, RH - 56, 'Plan bis 2. Apr. verlängert · Rückgängig', { maxW: 300 }) }), '<b>Loslassen:</b> Der Plan hat jetzt 13 Wochen, der Balken liegt 15. März – 2. Apr. Ein Hinweis mit „Rückgängig“ bestätigt es.');
		}
	}
	if (key === 'left') {
		const t = 'Anforderungen', [fx, fy] = RX.left;
		push(planTile(P, (c, L) => { const b = lift(c, L, t); pointer(c, b.x + 50, b.y + 30); plakette(c, b.x + b.w / 2, b.y, '4.–15. Jan. · 2 Wochen', { align: 'left' }); if (v === 'R3') zone(c, 4, L.S.axisH + 4, L.S.head - 8, L.bodyBottom - L.S.axisH - 8, 'Davor'); }, fx, fy), v === 'R3' ? '<b>Nach links ziehen.</b> Der Balken steht schon am Anfang. Über der Kopfspalte erscheint eine Fläche „Davor“.' : '<b>Nach links ziehen.</b> „Anforderungen“ beginnt schon am ersten Tag des Plans (4. Jan.).');
		if (v === 'R1') {
			push(planTile(P, (c, L) => { const b = lift(c, L, t); stop(c, L.left, b.y - 16, b.y + b.h + 16); trail(c, [b.x + 50, b.y + 30], [60, b.y + 30]); pointer(c, 60, b.y + 30); plakette(c, b.x, b.y, 'Planbeginn · 4.–15. Jan.', { align: 'left' }); }, fx, fy), '<b>Weiter nach links:</b> Anschlag an der Kopfspalte. Die Plakette sagt „Planbeginn“.');
			push(planTile(P, (c, L) => { const b = findBar(L, t); selection(c, b.x, b.y, b.w, b.h, { r: 8 }); }, fx, fy, { scr: ctxAt(M(1, 4), M(1, 15)) }), '<b>Loslassen:</b> unverändert. Früher beginnen geht über das Startdatum des Plans oder den linken Rand.');
		} else {
			const P2 = mvBar(Object.assign(clone(P), { start: D(2026, 12, 28), n: 13 }), t, { s: D(2026, 12, 28), e: M(1, 8) });
			push(planTile(P2, (c, L) => { newWeek(c, L, 0); if (v === 'R3') zone(c, 4, L.S.axisH + 4, L.S.head - 8, L.bodyBottom - L.S.axisH - 8, 'Davor', true); const b = lift(c, L, t); pointer(c, v === 'R3' ? 90 : b.x + 30, b.y + 30); plakette(c, b.x, b.y, v === 'R2' ? '28. Dez. – 8. Jan. · Plan beginnt 1 Woche früher' : 'Loslassen: Plan beginnt 28. Dez.', { align: 'left' }); }, fx, fy), v === 'R2' ? '<b>Vor den Anfang:</b> Vorn kommt eine Woche dazu (KW 53, getönt), alles andere rückt nach rechts, behält aber seine Daten.' : '<b>Auf der Fläche „Davor“:</b> Die neue Woche wird schon angedeutet, die Plakette nennt den neuen Anfang.');
			push(planTile(P2, (c, L) => { const b = findBar(L, t); selection(c, b.x, b.y, b.w, b.h, { r: 8 }); }, fx, fy, { scr: c => toast(c, RW / 2, RH - 56, 'Plan beginnt am 28. Dez. 2026 · Rückgängig', { maxW: 300 }) }), '<b>Loslassen:</b> Der Plan beginnt eine Woche früher; die Daten aller anderen Balken bleiben gleich.');
		}
	}
	if (key === 'over') {
		const t = 'Nutzertests', o0 = rectOf(P, t), [fx, fy] = RX.over;
		push(planTile(P, (c, L) => { const b = lift(c, L, t); pointer(c, b.x + 60, b.y + 36); plakette(c, b.x + b.w / 2, b.y, 'Test · 8.–19. März'); }, fx, fy), '<b>„Nutzertests“ nach unten ziehen.</b> Darunter liegt „Schulung Redaktion“ (1.–19. März).');
		if (v === 'R1') {
			const P1 = mvBar(P, t, { row: 4 }), hatch = (c, L) => { const a = findBar(L, 'Schulung Redaktion'), b = findBar(L, t), x0 = Math.max(a.x, b.x), x1 = Math.min(a.x + a.w, b.x + b.w); c.save(); rr(c, x0, b.y - 6, x1 - x0, b.h + 12, 6); c.setLineDash([6, 4]); c.strokeStyle = PAL.koralle[1]; c.lineWidth = 2; c.stroke(); c.restore(); return b; };
			push(planTile(P1, (c, L) => { origin(c, o0); const b = lift(c, L, t); hatch(c, L); pointer(c, b.x + 60, b.y + 30); warnPlak(c, b.x + b.w / 2, b.y - 6, 'Überschneidet „Schulung Redaktion“'); }, fx, fy + 30), '<b>Über dem anderen Balken:</b> Die Überschneidung wird koralle umrandet, die Plakette warnt.');
			push(planTile(P1, (c, L) => { const b = hatch(c, L); icon(c, 'warning', b.x + b.w + 8, b.y + 14, 20, PAL.koralle[1]); selection(c, b.x, b.y, b.w, b.h, { r: 8 }); }, fx, fy + 30, { scr: ctxAt(M(3, 8), M(3, 19)) }), '<b>Loslassen:</b> Er liegt darauf, mit Warnzeichen. „Schulung Redaktion“ ist halb verdeckt, bis jemand eine Lösung wählt.');
		} else {
			const P2 = mvBar(withLanes(clone(P), 4), t, { row: 4, lane: 1 });
			push(planTile(P2, (c, L) => { origin(c, o0); const b = lift(c, L, t); pointer(c, b.x + 60, b.y + 30); plakette(c, b.x + b.w / 2, b.y, 'Launch · 2. Bahn · 8.–19. März'); }, fx, fy + 60), '<b>Über dem anderen Balken:</b> Die Zeile „Launch“ wird sofort höher und bekommt eine zweite Bahn. Nichts verdeckt etwas.');
			push(planTile(P2, (c, L) => { const b = findBar(L, t); selection(c, b.x, b.y, b.w, b.h, { r: 8 }); }, fx, fy + 60, { scr: ctxAt(M(3, 8), M(3, 19)) }), '<b>Loslassen:</b> Beide Balken liegen parallel in „Launch“. Wird die Bahn frei, wird die Zeile wieder 80 hoch.');
		}
	}
	if (key === 'out') {
		const t = 'Nutzertests', [fx, fy] = RX.out;
		push(planTile(P, (c, L) => { const b = findBar(L, t); selection(c, b.x, b.y, b.w, b.h, { r: 8 }); }, fx, fy - 60, { h: 300, scr: (c) => { ctxbar(c, 8, 8, miniCtx(M(3, 8), M(3, 19), { menu: true })); menu(c, 70, 68, [{ i: 'pencil-simple', t: 'Umbenennen' }, { i: 'link-simple', t: 'Abhängigkeit' }, { sep: true }, { i: 'arrow-u-up-right', t: 'Als Form herauslösen', sub: 'Daten bleiben als Text', hov: true, big: 52 }, { i: 'trash', t: 'Löschen' }], { w: 240 }); } }), '<b>Bewusst heraus:</b> Balken wählen, „⋯“, „Als Form herauslösen“. Nur dort, nie beim Ziehen.');
		const P2 = clone(P); P2.rows[3].bars = []; P2.deps = [['Visuelles Design', 'Frontend-Umsetzung']];
		const FS = { sw: 1.5, tone: true, fs: 15, lh: 1.25, pad: 10, roundR: 12, rectR: 8, ink: '#3d4044' };
		const form = { k: 'round', x: 900, y: 560, w: 200, h: 76, color: 'orange', text: 'Nutzertests\n8.–19. März 2027' };
		const drawForm = (c, L, sel) => { const fb = findBar(L, 'Frontend-Umsetzung'); connector(c, { a: { x: fb.x + fb.w, y: fb.y + fb.h / 2, dx: 1, dy: 0 }, b: { x: form.x + form.w / 2, y: form.y, dx: 0, dy: -1 } }, { corner: 10, defEnd: 'triangle' }); shape(c, { ...form, text: 'Nutzertests · 8.–19. März 2027', sel }, FS); };
		push(planTile(P2, (c, L) => drawForm(c, L, true), fx, fy + 80, { h: 300, scr: c => toast(c, RW / 2, 300 - 56, '„Nutzertests“ ist jetzt eine Form · Rückgängig', { maxW: 310 }) }), '<b>Ergebnis:</b> eine Form mit Name und Daten als Text, Abhängigkeit als Verbinder. Ein Hinweis mit „Rückgängig“ bleibt 8 s stehen.');
		push(planTile(P2, (c, L) => { const R = L.rows[3]; ghostBar(c, L, 3, M(3, 8), M(3, 19), { plus: false }); const fb = findBar(L, 'Frontend-Umsetzung'); void fb; withShadow(c, { y: 8, blur: 18, a: .22 }, () => { rr(c, 930, R.y + 40, 200, 76, 12); c.fillStyle = PAL.orange[0]; c.fill(); }); shape(c, { ...form, x: 930, y: R.y + 40, text: 'Nutzertests · 8.–19. März 2027' }, FS); pointer(c, 1000, R.y + 70); plakette(c, L.xOf(M(3, 8)) + 80, R.y + 16, 'Als Balken übernehmen · 8.–19. März'); }, fx, fy, { h: 300 }), '<b>Zurück:</b> Die Form auf eine Zeile ziehen. Steht ein Datum im Text, schlägt der Plan „Als Balken übernehmen“ vor (F17).');
	}
	return S;
}
/* Meilenstein und Ereignis am Rand */
function rExtra(v) {
	const S = [], t = 'Go-live';
	const mvMs = (p, d) => { const q = clone(p); q.rows[4].ms[0].d = d; return q; };
	if (v === 'R1') S.push({ spec: planTile(mvMs(P6, M(3, 26)), (c, L) => { const m = L.ms.find(q => q.m.t === t); stop(c, L.W, m.y - 30, m.y + 30); pointer(c, L.W + 70, m.y + 6); trail(c, [m.x, m.y + 6], [L.W + 70, m.y + 6]); plakette(c, m.x, m.y - 16, 'Planende · 26. März'); }, 1060, 380), cap: '<b>Meilenstein:</b> Er stoppt am letzten Tag des Plans, wie ein Balken.' });
	else S.push({ spec: planTile(mvMs(Object.assign(clone(P6), { n: 13 }), M(4, 1)), (c, L) => { newWeek(c, L, 12); if (v === 'R3') vZone(c, L.left + 12 * L.U + 6, 6, L.U - 12, L.bodyBottom - 12, '1 Woche anhängen', true); const m = L.ms.find(q => q.m.t === t); pointer(c, m.x + 6, m.y + 6); plakette(c, m.x, m.y - 16, v === 'R2' ? '1. Apr. · Plan +1 Woche' : 'Loslassen: Plan +1 Woche'); }, 1100, 380), cap: v === 'R2' ? '<b>Meilenstein:</b> Der Plan wächst mit, wie beim Balken.' : '<b>Meilenstein:</b> dieselbe Fläche wie beim Balken.' });
	/* Ereignis auf dem Zeitstrahl „Herbst 1989“: über das Ende der Linie */
	const ev = 'Brandenburger Tor', grow = v !== 'R1', HB2 = clone(HB), e = HB2.events.find(q => q.t === ev);
	e.d = grow ? D(1990, 1, 12) : D(1989, 12, 31);
	const end = grow ? D(1990, 2, 1) : D(1990, 1, 1);
	const L0 = layCard(HB2, 'D3', { b: end }), it = L0.items.find(q => q.e && q.e.t === ev), x = L0.sc.X(e.d);
	S.push({ spec: crop(c => { const r = drawD(c, HB2, 'D3', { L: L0, sel: ev, mode: 'card', after: (cc, L) => { if (grow) { const a = L.sc.X(D(1990, 1, 1)); cc.fillStyle = 'rgba(0,103,158,.08)'; cc.fillRect(a, 2, L.sc.X(end) - a, L.H - 4); } if (v === 'R3') vZone(cc, L.sc.X(D(1990, 1, 1)) + 4, 8, L.sc.X(end) - L.sc.X(D(1990, 1, 1)) - 8, L.H - 16, 'Linie verlängern', true); if (v === 'R1') stop(cc, L.sc.x1, L.lineY - 30, L.lineY + 30); pointer(cc, x + 4, L.lineY + 4); plakette(cc, x, L.lineY - 14, v === 'R1' ? 'Linienende · 31. Dez. 1989' : v === 'R2' ? '12. Jan. 1990 · Linie +1 Monat' : 'Loslassen: Linie +1 Monat'); } }); return r; }, { w: RW, h: RH, z: .8, fx: x - 60, fy: L0.lineY - 40 }), cap: v === 'R1' ? '<b>Ereignis:</b> Am Ende der Linie stoppt es. Senkrecht lässt es sich gar nicht ziehen: die Karte sucht ihren Platz selbst.' : v === 'R2' ? '<b>Ereignis:</b> Die Linie wächst um einen Monat mit (getönt).' : '<b>Ereignis:</b> Am Linienende erscheint dieselbe Fläche; erst Loslassen darauf verlängert.' });
	void it;
	return S;
}
Object.assign(window, { rScen, rExtra, planTile, mvBar, RX, RW, RH });
