/* Runde 6 · Zeitstrahl: Daten, Platzierung ohne Überdecken (C-d), Varianten C0–C3, logarithmisch, Telefon. */
const yf = n => { const d = DT(n), y = d.getUTCFullYear(); return y + (n - D(y, 1, 1)) / (D(y + 1, 1, 1) - D(y, 1, 1)); };
const CATS = { politik: { n: 'Politik', col: 'koralle' }, gesellschaft: { n: 'Gesellschaft', col: 'salbei' }, technik: { n: 'Technik', col: 'indigo' } };
function makeChron() {
	return {
		title: 'Deutsche Geschichte nach 1945', from: 1945, to: 2025, unit: 'year',
		events: [
			{ t: 'Kriegsende', d: D(1945, 5, 8), cat: 'politik', k: 'big', i: 'flag', txt: 'Bedingungslose Kapitulation der Wehrmacht' },
			{ t: 'Grundgesetz', d: D(1949, 5, 23), cat: 'politik', k: 'card', i: 'scroll' },
			{ t: 'Mauerbau', d: D(1961, 8, 13), cat: 'politik', k: 'card', i: 'wall' },
			{ t: 'Mondlandung', d: D(1969, 7, 20), cat: 'technik', k: 'image', img: 'mond', i: 'rocket' },
			{ t: 'Mauerfall', d: D(1989, 11, 9), cat: 'politik', k: 'big', img: 'mauer', i: 'wall' },
			{ t: 'Wiedervereinigung', d: D(1990, 10, 3), cat: 'politik', k: 'card', i: 'handshake' },
			{ t: 'Euro als Bargeld', d: D(2002, 1, 1), cat: 'gesellschaft', k: 'point', i: 'currency-eur' },
			{ t: 'Corona-Lockdown', d: D(2020, 3, 22), cat: 'gesellschaft', k: 'point', i: 'virus' },
		],
		periods: [
			{ t: 'Besatzungszeit', a: 1945.35, b: 1949.39, col: 'sand', lvl: 0 },
			{ t: 'Teilung', a: 1949.39, b: 1990.75, col: 'tuerkis', lvl: 0 },
			{ t: 'Kalter Krieg', a: 1947, b: 1991.99, col: 'lila', lvl: 1, label: '1947–1991' },
		],
	};
}
/* Ablauf 6: 15 Ereignisse in 20 Jahren, davon 5 im Jahr 1989 */
function makeDense() {
	const E = (t, y, m, d, cat, k = 'point', i) => ({ t, d: D(y, m, d), cat, k, i });
	return {
		title: 'Deutschland 1980–2000', from: 1980, to: 2000, unit: 'year',
		events: [
			E('Gründung der Grünen', 1980, 1, 13, 'politik'), E('Kohl wird Kanzler', 1982, 10, 1, 'politik'), E('Gorbatschow an der Macht', 1985, 3, 11, 'politik'),
			E('Tschernobyl', 1986, 4, 26, 'technik', 'card', 'warning'), E('Honecker in Bonn', 1987, 9, 7, 'politik'),
			E('Ungarn öffnet Grenzzaun', 1989, 5, 2, 'politik'), E('Paneuropäisches Picknick', 1989, 8, 19, 'gesellschaft'), E('Montagsdemo Leipzig', 1989, 10, 9, 'gesellschaft'),
			{ t: 'Mauerfall', d: D(1989, 11, 9), cat: 'politik', k: 'big', img: 'mauer', i: 'wall' }, E('Runder Tisch', 1989, 12, 7, 'politik'),
			E('Wiedervereinigung', 1990, 10, 3, 'politik', 'card', 'handshake'), E('Hauptstadtbeschluss', 1991, 6, 20, 'politik'), E('Vertrag von Maastricht', 1993, 11, 1, 'politik'),
			E('Verhüllter Reichstag', 1995, 6, 24, 'gesellschaft'), E('Euro als Buchgeld', 1999, 1, 1, 'gesellschaft'),
		],
		periods: [{ t: 'Friedliche Revolution', a: 1989.75, b: 1990.25, col: 'orange', lvl: 0 }],
	};
}
/* ── Ereignis-Größen je Art (C-a) ── */
function evSize(c, e) {
	if (e.k === 'point') { return { w: Math.max(tw(c, e.t, 13, 700), tw(c, fmt(e.d), 12)) + 8, h: 38 }; }
	if (e.k === 'card') return { w: 184, h: 78 };
	if (e.k === 'image') { const w = 168; return { w, h: Math.round(w * IMGR[e.img]) + 58 }; }
	if (e.k === 'big') { const w = 248; return { w, h: (e.img ? Math.round(w * IMGR[e.img]) : 0) + (e.txt ? 104 : 78) }; }
	return { w: 160, h: 72 };
}
/* Platzierung ohne Überdecken: oben zuerst, sonst unten, sonst eine Etage höher (Skyline, 12 Abstand) */
function placeEvents(c, CH, xOf, lineY, o = {}) {
	const up = [], dn = [], out = [], G = 12, aStart = o.aboveGap ?? 52, bStart = o.belowStart ?? 100, minX = o.minX ?? 8, maxX = o.maxX ?? 1e9;
	const hit = (list, r) => list.find(q => r.x < q.x + q.w + G && r.x + r.w + G > q.x && r.y < q.y + q.h + G && r.y + r.h + G > q.y);
	const evs = [...CH.events].sort((a, b) => a.d - b.d);
	for (const e of evs) {
		const s = evSize(c, e), cx = xOf(yf(e.d)); let x = cx - (e.k === 'point' ? 0 : s.w / 2); if (e.k === 'point') x = cx + 2;
		x = Math.max(minX, Math.min(maxX - s.w, x));
		let ra = { x, y: lineY - aStart - s.h, w: s.w, h: s.h }, q; while ((q = hit(up, ra))) ra.y = q.y - G - s.h;
		let rb = { x, y: lineY + bStart, w: s.w, h: s.h }; while ((q = hit(dn, rb))) rb.y = q.y + q.h + G;
		const costA = lineY - aStart - s.h - ra.y, costB = rb.y - lineY - bStart;
		const useUp = o.below === false || (o.alt ? (out.length % 2 === 0 ? costA <= costB + 40 : costA + 40 < costB) : costA <= costB + (e.k === 'big' ? 400 : 60));
		const r = useUp ? ra : rb; (useUp ? up : dn).push(r);
		out.push({ e, ...r, cx, up: useUp });
	}
	return out;
}
/* Karte zeichnen */
function evCard(c, p, o = {}) {
	const { e, x, y, w, h } = p, cat = CATS[e.cat], col = PAL[cat.col];
	if (o.flat) return;
	if (e.k === 'point') {
		txt(c, e.t, x, y + 12, 13, { wt: 700 }); txt(c, fmt(e.d), x, y + 29, 12, { color: MUTED });
		return;
	}
	const big = e.k === 'big', fill = big ? col[0] : WHITE, r = 8;
	withShadow(c, { y: 1, blur: 2, a: .10 }, () => { rr(c, x, y, w, h, r); c.fillStyle = fill; c.fill(); });
	withShadow(c, { y: 5, blur: 14, a: .09 }, () => { rr(c, x, y, w, h, r); c.fillStyle = fill; c.fill(); });
	rr(c, x, y, w, h, r); c.strokeStyle = rgba(col[1], big ? .5 : .22); c.lineWidth = 1; c.stroke();
	let ty = y + 12;
	if (e.img && readable(c, 4, 1)) { const ih = Math.round(w * IMGR[e.img]); picture(c, e.img, x, y, w, ih, r, 'top'); ty = y + ih + 12; }
	if (readable(c, 12)) {
		icon(c, e.i || 'circle', x + 12, ty, 16, col[1]);
		txt(c, fmt(e.d), x + 34, ty + 8, 12, { color: big ? INK : MUTED, wt: big ? 700 : 400 });
		if (big) { drawText(c, e.t, { x: x + 12, y: ty + 22, w: w - 24, h: 30 }, { size: 22, wt: 700, align: 'left', valign: 'top', fixed: true, lh: 1.15 }); if (e.txt) drawText(c, e.txt, { x: x + 12, y: ty + 52, w: w - 24, h: 34 }, { size: 13, align: 'left', valign: 'top', fixed: true, lh: 1.3 }); }
		else drawText(c, e.t, { x: x + 12, y: ty + 22, w: w - 24, h: 38 }, { size: 15, wt: 700, align: 'left', valign: 'top', fixed: true, lh: 1.2 });
	}
	if (o.sel === e.t) selection(c, x, y, w, h, { r });
}
function stemAndDot(c, p, lineY, o = {}) {
	const { e, x, y, w, h, cx, up } = p, col = PAL[CATS[e.cat].col];
	const ax = e.k === 'point' ? cx : Math.max(x + 14, Math.min(x + w - 14, cx)), ay = up ? y + h : y;
	if (!o.flat) { c.strokeStyle = col[1]; c.lineWidth = 1.5; c.beginPath(); c.moveTo(ax, e.k === 'point' && up ? y + h - 2 : ay); if (ax !== cx) { const my = up ? lineY - 18 : lineY + 18; c.lineTo(ax, my); c.lineTo(cx, my); } c.lineTo(cx, lineY); c.stroke(); }
	const r = e.k === 'big' ? 9 : e.k === 'point' ? 6 : 7;
	c.beginPath(); c.arc(cx, lineY, r, 0, 7); c.fillStyle = o.flat ? col[1] : WHITE; c.fill(); if (!o.flat) { c.strokeStyle = col[1]; c.lineWidth = 3; c.stroke(); }
}
function legend(c, x, y, cats, o = {}) {
	let xx = x; const items = Object.values(cats);
	const total = items.reduce((s, k) => s + tw(c, k.n, 13) + 34, 0); if (o.align === 'right') xx = x - total;
	items.forEach(k => { c.beginPath(); c.arc(xx + 6, y, 6, 0, 7); c.fillStyle = PAL[k.col][1]; c.fill(); txt(c, k.n, xx + 18, y, 13); xx += tw(c, k.n, 13) + 34; });
}

/* ── C1: Epochen auf der Linie, Karten in Etagen ── */
function chronLayoutH(c, CH, o = {}) {
	const pad = 48, span = CH.to - CH.from, ppy = o.ppy || 16, W = pad * 2 + span * ppy, xOf = t => pad + (t - CH.from) * ppy;
	const pl = placeEvents(c, CH, xOf, 0, { minX: 12, maxX: W - 12, belowStart: o.belowStart ?? 100, aboveGap: 52 });
	const top = Math.min(0, ...pl.map(p => p.y)), bot = Math.max(110, ...pl.map(p => p.y + p.h));
	const lineY = -top + 64;
	pl.forEach(p => p.y += lineY);
	return { W, H: lineY + bot + 28, xOf, lineY, pl, ppy };
}
function drawC1(c, CH, o = {}) {
	const L = chronLayoutH(c, CH, o), { W, H, xOf, lineY, pl } = L;
	frame(c, { x: 0, y: 0, w: W, h: H, title: CH.title, flat: o.flat });
	if (!o.flat) legend(c, W - 20, 28, CATS, { align: 'right' });
	/* Linie: 6 dick, Epochen als breite farbige Abschnitte (C-e) */
	const LW = 6; c.fillStyle = LINE; c.fillRect(xOf(CH.from), lineY - LW / 2, xOf(CH.to) - xOf(CH.from), LW);
	const P0 = CH.periods.filter(p => p.lvl === 0), P1 = CH.periods.filter(p => p.lvl === 1);
	P0.forEach(p => { const x0 = xOf(p.a), x1 = xOf(p.b); rr(c, x0, lineY - 14, x1 - x0, 28, 6); c.fillStyle = PAL[p.col][1]; c.fill(); const nm = p.t, fits = tw(c, nm, 14, 700) + 20 < x1 - x0; if (fits) txt(c, nm, x0 + 12, lineY + .5, 14, { wt: 700, color: WHITE }); else txt(c, nm, x0, lineY + 30, 13, { wt: 700, color: PAL[p.col][1] }); });
	P1.forEach(p => { const x0 = xOf(p.a), x1 = xOf(p.b), yy = lineY + 52, col = PAL[p.col][1]; c.fillStyle = col; c.fillRect(x0, yy, x1 - x0, 2); c.fillRect(x0, yy - 6, 2, 8); c.fillRect(x1 - 2, yy - 6, 2, 8); const t = `${p.t} · ${p.label}`, w2 = tw(c, t, 13, 700) + 16, mx = (x0 + x1) / 2; if (readable(c, 13)) { c.fillStyle = WHITE; c.fillRect(mx - w2 / 2, yy - 9, w2, 20); txt(c, t, mx, yy + 1, 13, { wt: 700, color: col, align: 'center' }); } });
	/* Jahre: alle 5, Jahrzehnte fett */
	for (let y = Math.ceil(CH.from / 5) * 5; y <= CH.to; y += 5) { const x = xOf(y); c.fillStyle = MUTED; c.fillRect(x - .5, lineY + 16, 1, 5); txt(c, String(y), x, lineY + 78, y % 10 ? 12 : 13, { wt: y % 10 ? 400 : 700, color: y % 10 ? MUTED : INK, align: 'center' }); }
	pl.forEach(p => stemAndDot(c, p, lineY, o));
	pl.forEach(p => o.draft === p.e.t ? draftCard(c, p, lineY) : evCard(c, p, o));
	return L;
}
/* Neue Karte im Bearbeiten: Bildfeld, Datum, Name, Text (Ablauf 4) */
function draftCard(c, p, ly) {
	const { x, y, w, h, cx } = p, z = c.Z;
	c.strokeStyle = SEL; c.lineWidth = 1.5; c.beginPath(); c.moveTo(cx, y + h); c.lineTo(cx, ly); c.stroke();
	withShadow(c, { y: 5, blur: 14, a: .12 }, () => { rr(c, x, y, w, h, 8); c.fillStyle = WHITE; c.fill(); }); rr(c, x, y, w, h, 8); c.strokeStyle = SEL; c.lineWidth = 2 / z; c.stroke();
	const zh = h - 112; rr(c, x + 10, y + 10, w - 20, zh, 6); c.fillStyle = '#f6f6f5'; c.fill(); c.setLineDash([5, 4]); c.strokeStyle = '#8a8c8e'; c.lineWidth = 1.5; c.stroke(); c.setLineDash([]);
	icon(c, 'image', x + w / 2 - 14, y + 18, 28, MUTED); txt(c, 'Bild hierher ziehen', x + w / 2, y + 62, 13, { align: 'center', wt: 700 });
	const bw = 104; [['Aus Dateien', 'folder-simple'], ['Hochladen', 'upload-simple']].forEach(([t2, i], k) => { const bx = x + 18 + k * (bw + 8), by = y + zh - 32; rr(c, bx, by, bw, 30, 15); c.fillStyle = WHITE; c.fill(); c.strokeStyle = '#8a8c8e'; c.lineWidth = 1; c.stroke(); icon(c, i, bx + 10, by + 7, 16, INK); txt(c, t2, bx + 30, by + 15, 12, { wt: 700 }); });
	txt(c, fmt(p.e.d), x + 14, y + zh + 26, 12, { color: MUTED }); editField(c, x + 10, y + zh + 38, w - 20, 32, p.e.t, { size: 15 }); txt(c, 'Text (optional)', x + 14, y + zh + 90, 13, { color: MUTED });
	c.beginPath(); c.arc(cx, ly, 9, 0, 7); c.fillStyle = WHITE; c.fill(); c.strokeStyle = PAL.koralle[1]; c.lineWidth = 3; c.stroke();
}
/* ── C0: heute (Screenshot 07): gelbe Karten 160 × 72, Stiel 48, abwechselnd, Bänder grün unter der Linie ── */
function drawC0(c, CH) {
	const W = 1376, H = 360, pad = 48, ppy = (W - 2 * pad) / (CH.to - CH.from), xOf = t => pad + (t - CH.from) * ppy, ly = H / 2;
	rr(c, 0, 0, W, H, 6); c.fillStyle = WHITE; c.fill(); c.strokeStyle = '#8a8c8e'; c.lineWidth = 1.5; c.stroke();
	c.fillStyle = LINE; c.fillRect(0, ly - 1, W, 2);
	for (let y = CH.from; y <= CH.to; y += 5) { const x = xOf(y); c.fillRect(x - 1, ly - 5, 2, 10); txt(c, String(y), x, ly + 14, 12, { align: 'center' }); }
	CH.periods.forEach((p, i) => { const x0 = xOf(p.a), x1 = xOf(p.b), yy = ly - 8 + i * 20; rr(c, x0, yy, x1 - x0, 16, 4); c.fillStyle = '#b2f2bb'; c.fill(); c.strokeStyle = '#2b8a3e'; c.lineWidth = 1; c.stroke(); txt(c, p.t, x0 + 4, yy + 8, 11, { maxW: x1 - x0 - 6 }); });
	CH.events.forEach((e, i) => { const cx = xOf(yf(e.d)), up = i % 2 === 0, y = up ? ly - 48 - 72 : ly + 48; c.fillStyle = '#b35c00'; c.fillRect(cx - .5, up ? y + 72 : ly, 1, 48); c.beginPath(); c.arc(cx, ly, 4, 0, 7); c.fill(); rr(c, cx - 80, y, 160, 72, 3); c.fillStyle = '#fff3bf'; c.fill(); c.strokeStyle = '#b35c00'; c.lineWidth = 1; c.stroke(); txt(c, fmt(e.d), cx - 72, y + 12, 11, { wt: 700 }); txt(c, e.t, cx - 72, y + 36, 12); });
	return { W, H };
}
/* ── C2: eine Spur je Kategorie (C-c), Epochen als getönte Abschnitte dahinter ── */
function drawC2(c, CH, o = {}) {
	const head = 150, pad = 40, ppy = o.ppy || 16, W = head + pad + (CH.to - CH.from) * ppy + pad, top = 76, laneH = 116, cats = Object.entries(CATS), H = top + cats.length * laneH + 48;
	const xOf = t => head + pad + (t - CH.from) * ppy;
	frame(c, { x: 0, y: 0, w: W, h: H, title: CH.title, flat: o.flat });
	CH.periods.filter(p => p.lvl === 0).forEach(p => { const x0 = xOf(p.a), x1 = xOf(p.b); c.fillStyle = rgba(PAL[p.col][0], .55); c.fillRect(x0, top - 4, x1 - x0, cats.length * laneH + 8); const nm = p.t; if (tw(c, nm, 14, 700) + 16 < x1 - x0) txt(c, nm, x0 + 8, top - 18, 14, { wt: 700 }); else txt(c, nm, x0, top - 40, 13, { wt: 700 }); });
	CH.periods.filter(p => p.lvl === 1).forEach(p => { const x0 = xOf(p.a), x1 = xOf(p.b), yy = H - 30, col = PAL[p.col][1]; c.fillStyle = col; c.fillRect(x0, yy, x1 - x0, 2); c.fillRect(x0, yy - 6, 2, 8); c.fillRect(x1 - 2, yy - 6, 2, 8); const t = `${p.t} · ${p.label}`, w2 = tw(c, t, 13, 700) + 16, mx = (x0 + x1) / 2; c.fillStyle = WHITE; c.fillRect(mx - w2 / 2, yy - 9, w2, 20); txt(c, t, mx, yy + 1, 13, { wt: 700, color: col, align: 'center' }); });
	for (let y = Math.ceil(CH.from / 10) * 10; y <= CH.to; y += 10) { const x = xOf(y); c.fillStyle = 'rgba(111,111,109,.35)'; c.fillRect(x - .5 / c.Z, top - 4, 1 / c.Z, cats.length * laneH + 8); txt(c, String(y), x, H - 54 + 0, 13, { wt: 700, align: 'center' }); }
	cats.forEach(([k, cat], i) => {
		const ly = top + i * laneH + laneH / 2 - 10, col = PAL[cat.col];
		c.beginPath(); c.arc(22, ly, 6, 0, 7); c.fillStyle = col[1]; c.fill(); txt(c, cat.n, 36, ly, 15, { wt: 700 });
		c.fillStyle = col[1]; c.fillRect(xOf(CH.from), ly - 1.5, xOf(CH.to) - xOf(CH.from), 3);
		const evs = CH.events.filter(e => e.cat === k).sort((a, b) => a.d - b.d); let endA = -1e9, endB = -1e9;
		evs.forEach(e => {
			const cx = xOf(yf(e.d)), lw = Math.max(tw(c, e.t, 14, 700), tw(c, fmt(e.d), 12)) + (e.img ? 82 : 0);
			const flip = cx < endA + 10 && cx >= endB + 10; if (flip) endB = cx + 12 + lw; else endA = cx + 12 + lw;
			const ty = flip ? ly + 20 : ly - 36;
			if (!o.flat) {
				let tx = cx + 12;
				if (e.img) { const ih = 48, iw = Math.round(ih / IMGR[e.img]); picture(c, e.img, tx, ty - 6, iw, ih, 4); tx += iw + 8; }
				txt(c, e.t, tx, ty + 6, 14, { wt: 700 }); txt(c, fmt(e.d), tx, ty + 24, 12, { color: MUTED });
				c.strokeStyle = col[1]; c.lineWidth = 1.5; c.beginPath(); c.moveTo(cx, ly); c.lineTo(cx, flip ? ty + 26 : ty - 4); c.stroke();
			}
			c.beginPath(); c.arc(cx, ly, e.k === 'big' ? 9 : 7, 0, 7); c.fillStyle = o.flat ? col[1] : WHITE; c.fill(); if (!o.flat) { c.strokeStyle = col[1]; c.lineWidth = 3; c.stroke(); }
		});
	});
	return { W, H, xOf };
}
/* ── C3: senkrecht (C-g); Abstand folgt der Zeit, große Lücken werden gestaucht und beschriftet ── */
function vertLayout(c, CH, w) {
	const lineX = 84, cw = w - lineX - 28, items = [...CH.events].sort((a, b) => a.d - b.d); let y = 72; const out = [];
	items.forEach((e, i) => {
		if (i) { const gap = yf(e.d) - yf(items[i - 1].d), add = Math.min(70, gap * 4); if (gap > 8) out.push({ gap: Math.round(gap), y: y - 2 }); y += add; }
		const ih = e.img ? Math.round(cw * IMGR[e.img]) : 0, h = e.k === 'point' ? 46 : ih + (e.k === 'big' ? 86 : 72);
		out.push({ e, x: lineX + 24, y, w: cw, h, ih }); y += h + 20;
	});
	return { lineX, H: y + 16, out };
}
function drawC3(c, CH, o = {}) {
	const W = o.w || 560, L = vertLayout(c, CH, W), { lineX, H, out } = L;
	if (!o.bare) frame(c, { x: 0, y: 0, w: W, h: H, title: o.title || CH.title });
	const y0 = 40, y1 = H - 24, toY = t => { /* Epochen: an den Ereignissen ausgerichtet */ const ev = out.filter(q => q.e); let best = ev[0]; for (const q of ev) if (yf(q.e.d) <= t) best = q; return best.y + (t > yf(best.e.d) ? best.h : 0); };
	c.fillStyle = LINE; c.fillRect(lineX - 2, y0, 4, y1 - y0);
	CH.periods.filter(p => p.lvl === 0).forEach(p => { const a = toY(p.a), b = Math.max(a + 30, toY(p.b)); rr(c, lineX - 5, a, 10, b - a, 5); c.fillStyle = PAL[p.col][1]; c.fill(); c.save(); c.translate(lineX - 14, a + 4); c.rotate(-Math.PI / 2); txt(c, p.t, -(b - a) + 8, 0, 12, { wt: 700, color: PAL[p.col][1], maxW: b - a - 12 }); c.restore(); });
	out.forEach(q => {
		if (q.gap) { txt(c, `${q.gap} Jahre später`, lineX + 24, q.y - 10, 12, { color: MUTED }); return; }
		const e = q.e, col = PAL[CATS[e.cat].col], cy = q.y + 18;
		txt(c, String(DT(e.d).getUTCFullYear()), lineX - 30, cy, 15, { wt: 700, align: 'right' });
		c.beginPath(); c.arc(lineX, cy, e.k === 'big' ? 9 : 7, 0, 7); c.fillStyle = WHITE; c.fill(); c.strokeStyle = col[1]; c.lineWidth = 3; c.stroke();
		if (e.k === 'point') { txt(c, e.t, q.x, q.y + 12, 15, { wt: 700 }); txt(c, fmt(e.d), q.x, q.y + 31, 13, { color: MUTED }); return; }
		evCard(c, { e, x: q.x, y: q.y, w: q.w, h: q.h }, o);
	});
	return { W, H };
}
/* ── Logarithmisch: „Erdgeschichte" (C-Log). Von rechts (heute) zurück: 1, 10, 100 … Jahre gleich breit; Zukunft getönt ── */
function drawLog(c, o = {}) {
	const now = 2026, dec = 128, n = 8, pad = 56, fut = 220, W = pad + n * dec + fut + 40, H = 400, ly = 250;
	const xAgo = a => pad + (n - Math.log10(Math.max(1, a))) * dec, xYear = y => y >= now ? pad + n * dec + (y - now) / 30 * fut : xAgo(now - y);
	frame(c, { x: 0, y: 0, w: W, h: H, title: 'Erdgeschichte' });
	const fx = xYear(now); c.fillStyle = rgba(PAL.grau[0], .7); c.fillRect(fx, 52, W - fx - 12, H - 64); txt(c, 'Zukunft', fx + 12, 72, 14, { wt: 700, color: MUTED });
	c.fillStyle = LINE; c.fillRect(pad, ly - 3, W - pad - 30, 6);
	c.save(); c.setLineDash([8, 6]); c.strokeStyle = LINE; c.lineWidth = 2; c.beginPath(); c.moveTo(fx, ly); c.lineTo(W - 24, ly); c.stroke(); c.restore();
	const labs = ['100 Mio.', '10 Mio.', '1 Mio.', '100 000', '10 000', '1000', '100', '10', '1'];
	labs.forEach((t, i) => { const x = pad + i * dec; c.fillStyle = MUTED; c.fillRect(x - .5, ly + 8, 1, 6); txt(c, t, x, ly + 30, 13, { align: 'center', wt: 700 }); });
	txt(c, 'Jahre vor heute (jede Stufe zehnmal so weit zurück)', pad, ly + 56, 12, { color: MUTED });
	c.fillStyle = PAL.koralle[1]; c.fillRect(fx - 1, 60, 2, H - 80); rr(c, fx - 28, 88, 56, 20, 10); c.fill(); txt(c, 'Heute', fx, 98, 12, { wt: 700, color: WHITE, align: 'center' });
	const ev = [
		{ t: 'Dinosaurier sterben aus', dt: '65 Mio. v. Chr.', x: xAgo(65e6 + now), cat: 'technik', i: 'bone', up: true },
		{ t: 'Erste Menschen', dt: '300 000 v. Chr.', x: xAgo(3e5 + now), cat: 'gesellschaft', i: 'footprints', up: false },
		{ t: 'Kolumbus', dt: '1492', x: xYear(1492), cat: 'politik', i: 'globe', up: true },
		{ t: 'Mondlandung', dt: '20. Juli 1969', x: xYear(1969.55), cat: 'technik', i: 'rocket', up: false },
		{ t: 'Ziel 2050', dt: '2050', x: xYear(2050), cat: 'gesellschaft', i: 'target', up: true, future: true },
	];
	ev.forEach(e => {
		const col = PAL[CATS[e.cat].col], w = 176, h = 64, x = Math.min(W - w - 20, Math.max(16, e.x - w / 2)), y = e.up ? ly - 46 - h : ly + 72;
		c.strokeStyle = col[1]; c.lineWidth = 1.5; if (e.future) c.setLineDash([4, 3]); c.beginPath(); c.moveTo(e.x, e.up ? y + h : y); c.lineTo(e.x, ly); c.stroke(); c.setLineDash([]);
		withShadow(c, { y: 1, blur: 2, a: .1 }, () => { rr(c, x, y, w, h, 8); c.fillStyle = WHITE; c.fill(); });
		rr(c, x, y, w, h, 8); c.strokeStyle = rgba(col[1], e.future ? .9 : .22); c.lineWidth = 1; if (e.future) c.setLineDash([5, 4]); c.stroke(); c.setLineDash([]);
		icon(c, e.i, x + 12, y + 12, 16, col[1]); txt(c, e.dt, x + 34, y + 20, 12, { color: MUTED }); txt(c, e.t, x + 12, y + 44, 15, { wt: 700, maxW: w - 24 });
		c.beginPath(); c.arc(e.x, ly, 7, 0, 7); c.fillStyle = WHITE; c.fill(); c.strokeStyle = col[1]; c.lineWidth = 3; c.stroke();
	});
	return { W, H };
}
Object.assign(window, { yf, CATS, makeChron, makeDense, placeEvents, evCard, evSize, stemAndDot, legend, drawC0, drawC1, drawC2, drawC3, drawLog, chronLayoutH, vertLayout });
