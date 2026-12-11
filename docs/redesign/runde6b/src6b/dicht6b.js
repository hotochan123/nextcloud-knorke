/* Runde 6b · Zeitstrahl mit dichten Stellen. D1 Fächer, D2 Gruppe, D3 Lupe.
   Drei Zoomstufen für alle: Karten (ab 60 %), Etiketten in Bildschirmgröße (35–60 %), Übersicht mit Dichtestreifen (unter 35 %).
   Alles in Leinwand-Einheiten; was „Bildschirm“ heißt, wird durch den Zoom geteilt. */
const DV = { TOP: 56, GA: 64, G: 12, CW: 140, CHh: 64, GW: 228, THR: 36, MINC: 4 };
const modeOf = z => z >= .6 ? 'card' : z >= .35 ? 'label' : 'over';
const evDate = (CH, d) => CH.unit === 'year' ? fmt(d) : fmt(d, false);

/* Geordnete Reihe ohne Überlappung, so nah wie möglich am Wunschort (isotone Regression, „Pool adjacent violators“) */
function pav(list, G) {
	const B = []; let off = 0;
	list.forEach((it, i) => {
		it._o = off; off += it.w + G; B.push({ s: it.want - it._o, n: 1, i0: i, i1: i });
		while (B.length > 1) { const p = B[B.length - 2], q = B[B.length - 1]; if (p.s / p.n > q.s / q.n) { p.s += q.s; p.n += q.n; p.i1 = q.i1; B.pop(); } else break; }
	});
	B.forEach(b => { const m = b.s / b.n; for (let i = b.i0; i <= b.i1; i++) list[i].x = m + list[i]._o; });
}
/* Je eine Reihe oben und unten (Fächer): oben zuerst, Große/Bilder/Gruppen immer oben */
function fan(items, G, upOnly) {
	const last = { up: -1e9, dn: -1e9 };
	items.sort((p, q) => p.cx - q.cx).forEach(it => {
		const want = it.cx - it.w / 2; it.want = want; let s;
		if (upOnly || it.pref) s = 'up'; else if (want >= last.up + G) s = 'up'; else if (want >= last.dn + G) s = 'dn'; else s = last.up <= last.dn ? 'up' : 'dn';
		it.side = s; last[s] = Math.max(last[s] + G, want) + it.w;
	});
	['up', 'dn'].forEach(s => pav(items.filter(i => i.side === s), G));
}

/* ── Grundlayout (Kartenstufe). Bestimmt Breite und Höhe des Frames; die gelten bei jedem Zoom ── */
function layCard(CH, v, o = {}) {
	const evs = [...CH.events, ...(o.add ? [o.add] : [])].sort((p, q) => p.d - q.d);
	const end = o.b ?? endOf(CH), so = { a: o.a, b: end, ppd: o.ppd };
	const base = mkScale(CH, so), cl = clustersOf(evs, base.X, DV.THR, DV.MINC);
	const lens = v === 'D3' ? (o.lens ?? lensFor(CH, cl, base)) : [];
	let sc = mkScale(CH, { ...so, lens });
	const inCl = new Set(); cl.forEach(g => g.forEach(e => inCl.add(e)));
	const items = [], groups = [];
	if (v === 'D2') {
		const grouped = new Set();
		cl.forEach(g => { const mem = g.filter(e => e.k !== 'big' && e.k !== 'image'); if (mem.length < 3) return; mem.forEach(e => grouped.add(e)); groups.push({ k: 'group', mem, all: g, a: g[0].d, b: g[g.length - 1].d, pref: true }); });
		groups.forEach(gp => items.push(gp));
		evs.forEach(e => { if (!grouped.has(e)) items.push({ k: 'ev', e }); });
	} else evs.forEach(e => items.push({ k: 'ev', e }));
	const place = () => items.forEach(it => { it.cx = it.k === 'group' ? (sc.X(it.a) + sc.X(it.b)) / 2 : sc.X(it.e.d); });
	items.forEach(it => {
		if (it.k === 'group') { it.w = DV.GW; it.h = groupH(it); return; }
		const e = it.e;
		if (e.k === 'big' || e.k === 'image') { const s = evSize(MC, e); it.w = s.w; it.h = s.h; it.kind = e.k; it.pref = true; }
		else if (v !== 'D2' && inCl.has(e)) { it.w = DV.CW; it.h = DV.CHh; it.kind = 'compact'; }
		else { it.w = 184; it.h = 78; it.kind = 'card'; }
	});
	place(); fan(items, DV.G);
	const minX = Math.min(...items.map(i => i.x)), shift = Math.max(0, 12 - minX);
	if (shift) { sc = mkScale(CH, { ...so, lens, pad: 48 + shift }); items.forEach(i => { i.x += shift; }); place(); }
	const W = Math.max(sc.x1 + 110, ...items.map(i => i.x + i.w + 12));
	const up = items.filter(i => i.side === 'up'), dn = items.filter(i => i.side === 'dn');
	const lineY = DV.TOP + (up.length ? Math.max(...up.map(i => i.h)) : 0) + DV.GA;
	const P0 = CH.periods.filter(p => !p.lvl), P1 = CH.periods.filter(p => p.lvl);
	const nameIn = p => tw(MC, p.t, 14, 700) + 24 < sc.X(p.b) - sc.X(p.a);
	const hasRows = P1.length > 0 || P0.some(p => !nameIn(p));
	const lane = hasRows ? 108 : 60;
	up.forEach(i => { i.y = lineY - DV.GA - i.h; }); dn.forEach(i => { i.y = lineY + lane; });
	const H = Math.max(300, lineY + lane + (dn.length ? Math.max(...dn.map(i => i.h)) : 0) + 24);
	return { CH, v, evs, sc, lens, cl, groups, items, W, H, lineY, hasRows, lane, end };
}
function groupH(g) { return 12 + 16 + 26 + Math.min(3, g.mem.length) * 20 + (g.mem.length > 3 ? 26 : 4) + 8; }

/* Zeilen unter der Linie: Jahre, Klammer 1, Klammer 2, Kartenreihe */
function rowsBelow(L, Z, mode) {
	if (mode === 'card') return { yr: 36, b1: 60, b2: 82, lane: L.lane };
	if (mode === 'label') return { yr: 18 / Z, b1: 32 / Z, b2: 46 / Z, lane: Math.min((L.hasRows ? 60 : 30) / Z, L.H - L.lineY - 34 / Z) };
	return { yr: 15 / Z, b1: 28 / Z, b2: 40 / Z, lane: 1e9 };
}
const bandH = (Z, mode) => mode === 'card' ? 14 : Math.max(14, 8 / Z);

/* ── Striche und Beschriftung der Achse, je Abschnitt in passender Feinheit ── */
function segsOf(sc) {
	const out = []; let cur = sc.a;
	[...sc.lens].sort((p, q) => p.a - q.a).forEach(l => { if (l.a > cur) out.push({ a: cur, b: l.a, k: 1 }); out.push({ a: Math.max(l.a, cur), b: l.b, k: l.k, lens: true }); cur = l.b; });
	if (cur < sc.b) out.push({ a: cur, b: sc.b, k: 1 }); return out;
}
function tickLevel(px) { const y = px * 365.25, m = px * 30.44, w = px * 7; if (y < 14) return 'y10'; if (y < 60) return 'y5'; if (y < 300) return 'y1'; if (m < 60) return 'q'; if (m < 400) return 'm'; if (w < 300) return 'w'; return 'd'; }
function ticksOf(sc, Z) {
	const out = [];
	for (const s of segsOf(sc)) {
		const lv = tickLevel(sc.ppd * s.k * Z), A = DT(s.a);
		const push = (d, lab, bold) => { if (d >= s.a && d < s.b) out.push({ d, lab, bold }); };
		if (lv[0] === 'y') { const st = lv === 'y10' ? 10 : lv === 'y5' ? 5 : 1; for (let y = Math.ceil(A.getUTCFullYear() / st) * st; D(y, 1, 1) < s.b; y += st) push(D(y, 1, 1), String(y), y % 10 === 0); }
		else if (lv === 'q' || lv === 'm') { const st = lv === 'q' ? 3 : 1; for (let y = A.getUTCFullYear(), m = 0; D(y, m + 1, 1) < s.b; m += st) { if (m > 11) { m -= 12; y++; } const d = D(y, m + 1, 1); push(d, m === 0 ? String(y) : MON_S[m], m === 0); } }
		else {
			for (let y = A.getUTCFullYear(), m = A.getUTCMonth(); D(y, m + 1, 1) < s.b; m++) { if (m > 11) { m -= 12; y++; } push(D(y, m + 1, 1), m === 0 ? `Jan. ${y}` : MON_S[m], true); }
			const step = lv === 'w' ? 7 : 1; for (let d = lv === 'w' ? mondayOf(s.a) : s.a; d < s.b; d += step) if (DT(d).getUTCDate() !== 1) push(d, lv === 'w' ? `${DT(d).getUTCDate()}.` : String(DT(d).getUTCDate()), false);
		}
	}
	/* erster Strich bekommt Monat und Jahr (Monatslinie) */
	if (out.length && sc.ppd > .5) { const f = out.find(t => t.bold); if (f && !/\d{4}/.test(f.lab)) f.lab = `${MON_S[DT(f.d).getUTCMonth()]} ${yr(f.d)}`; }
	return out;
}
/* Text mit weißem Grund (liegt über Stielen) */
function plate(c, t, x, y, s, o = {}) {
	if (!o.always && !readable(c, s)) return 0;
	const w = tw(c, t, s, o.wt || 400), al = o.align || 'center', x0 = al === 'center' ? x - w / 2 : al === 'right' ? x - w : x, p = 3 * (o.k || 1);
	c.fillStyle = WHITE; c.fillRect(x0 - p, y - s * .62, w + 2 * p, s * 1.24);
	txt(c, t, x, y, s, { ...o, always: true }); return w;
}
function axisD(c, L, Z, mode, R) {
	const { sc, lineY } = L, k = mode === 'card' ? 1 : 1 / Z, hb = bandH(Z, mode), placed = [];
	const T = ticksOf(sc, Z); L._lensLab = []; if (mode === 'over') sc.lens.forEach(l => { const t = `Lupe ${l.k}×`, x = sc.X(l.a) + 6 * k, w = tw(c, t, 11 * k, 700); placed.push([x, x + w]); L._lensLab.push({ t, x }); });
	T.forEach(t => { const x = sc.X(t.d); c.fillStyle = MUTED; c.fillRect(x - .5 * k, lineY + hb + 2 * k, 1 * k, (t.bold ? 7 : 5) * k); });
	[...T].sort((p, q) => q.bold - p.bold).forEach(t => {
		const s = (t.bold ? (mode === 'card' ? 13 : 11) : (mode === 'card' ? 12 : 11)) * k, x = sc.X(t.d), w = tw(c, t.lab, s, t.bold ? 700 : 400);
		if (placed.some(p => x - w / 2 < p[1] + 8 * k && x + w / 2 > p[0] - 8 * k)) return;
		if (x - w / 2 < 4 * k || x + w / 2 > L.W - 4 * k) return;
		placed.push([x - w / 2, x + w / 2]); t.shown = true;
	});
	return T;
}
/* Lupe: getönter Abschnitt über die ganze Höhe, Maßstabsfugen auf der Linie, Name unten */
function lensBack(c, L, Z, mode) {
	const k = mode === 'card' ? 1 : 1 / Z;
	L.sc.lens.forEach(l => {
		const a = L.sc.X(l.a), b = L.sc.X(l.b); c.fillStyle = rgba(PAL.grau[0], .42); c.fillRect(a, 2, b - a, L.H - 4);
		if (mode === 'over') return; const t = `Lupe · ${l.k}-fach gedehnt`, s = (mode === 'card' ? 12 : 11) * k; if (tw(c, t, s, 700) + 16 * k < b - a) txt(c, t, (a + b) / 2, mode === 'card' ? L.H - 12 : 14 * k, s, { wt: 700, color: MUTED, align: 'center', always: true });
	});
}
/* Maßstabswechsel: gestrichelte Grenze über die ganze Höhe, mit Lücke um Linie und Epoche (nichts liegt auf dem Band); oben ein Bruchzeichen „//“ */
function lensJoints(c, L, Z, mode) {
	const k = mode === 'card' ? 1 : 1 / Z, ly = L.lineY, hb = bandH(Z, mode), gap = hb + 8 * k;
	L.sc.lens.forEach(l => [L.sc.X(l.a), L.sc.X(l.b)].forEach(x => {
		c.save(); c.setLineDash([4 * k, 4 * k]); c.strokeStyle = rgba(PAL.grau[1], .7); c.lineWidth = 1 * k; c.beginPath();
		c.moveTo(x, 22 * k); c.lineTo(x, ly - gap); c.moveTo(x, ly + gap); c.lineTo(x, L.H - 4 * k); c.stroke(); c.restore();
		const y = 14 * k; c.fillStyle = WHITE; c.fillRect(x - 8 * k, y - 8 * k, 16 * k, 16 * k);
		c.strokeStyle = INK; c.lineWidth = 1.5 * k; c.beginPath(); c.moveTo(x - 6 * k, y + 6 * k); c.lineTo(x - 1 * k, y - 6 * k); c.moveTo(x + 1 * k, y + 6 * k); c.lineTo(x + 6 * k, y - 6 * k); c.stroke();
	}));
}

/* ── Elemente je Stufe ── */
function itemsFor(c, L, Z, mode) {
	if (mode === 'card') return L.items;
	const { sc, CH } = L, k = 1 / Z, out = [];
	if (mode === 'label') {
		const grouped = new Set(); L.groups.forEach(g => g.mem.forEach(e => grouped.add(e)));
		L.groups.forEach(g => { const t = `${spanTxt(CH, g.a, g.b)} · ${g.mem.length} Ereignisse`; out.push({ k: 'chip', g, t, cx: (sc.X(g.a) + sc.X(g.b)) / 2, w: (tw(c, t, 12, 700) + 24) * k, h: 24 * k, pref: true }); });
		L.evs.forEach(e => { if (grouped.has(e)) return; const dt = evDate(CH, e.d), tt = cut(c, e.t, 150, 12, 700); out.push({ k: 'lab', e, t: tt, dt, cx: sc.X(e.d), w: (Math.max(tw(c, tt, 12, 700), tw(c, dt, 11)) + 8 + (e.img ? 46 : 0)) * k, h: 30 * k, pref: e.k === 'big' || e.k === 'image' }); });
		fan(out, 10 * k);
		const R = rowsBelow(L, Z, mode), hb = bandH(Z, mode);
		out.forEach(i => { i.y = i.side === 'up' ? L.lineY - hb - 24 * k - i.h : L.lineY + R.lane; });
		return out;
	}
	/* Übersicht: nur große Ereignisse und je dichter Stelle ein Zahlenschild */
	const cl = L.v === 'D3' ? [] : L.cl;
	cl.forEach(g => { const t = `${spanTxt(CH, g[0].d, g[g.length - 1].d)} · ${g.length} Ereignisse`; out.push({ k: 'chip', cl: g, t, cx: (sc.X(g[0].d) + sc.X(g[g.length - 1].d)) / 2, w: (tw(c, t, 12, 700) + 24) * k, h: 22 * k }); });
	L.evs.filter(e => e.k === 'big' || e.k === 'image').forEach(e => { const t = `${e.t} · ${CH.unit === 'year' ? yr(e.d) : fmt(e.d, false)}`; out.push({ k: 'olab', e, t, cx: sc.X(e.d), w: (tw(c, t, 12, 700) + 8) * k, h: 18 * k }); });
	fan(out, 10 * k, true);
	return out;
}
const cut = (c, t, maxW, s, wt) => { if (tw(c, t, s, wt) <= maxW) return t; let r = t; while (r.length > 2 && tw(c, r + '…', s, wt) > maxW) r = r.slice(0, -1); return r + '…'; };

/* Dichtestreifen (D-f): je Jahr (bzw. Woche, in der Lupe feiner) ein Stapel aus Kästchen in Kategoriefarbe */
function histo(c, L, Z) {
	const { sc, lineY, CH } = L, k = 1 / Z, hb = bandH(Z, 'over'), bins = [];
	for (const s of segsOf(sc)) {
		const px = sc.ppd * s.k * Z; let st;
		if (CH.unit === 'year') st = px * 365 < 60 ? 'y' : px * 91 < 60 ? 'q' : 'm'; else st = px * 7 < 40 ? 'w' : 'd';
		let d = s.a;
		while (d < s.b) {
			const T = DT(d); let n;
			if (st === 'y') n = D(T.getUTCFullYear() + 1, 1, 1); else if (st === 'q') n = D(T.getUTCFullYear(), Math.floor(T.getUTCMonth() / 3) * 3 + 4, 1); else if (st === 'm') n = D(T.getUTCFullYear(), T.getUTCMonth() + 2, 1); else if (st === 'w') n = mondayOf(d) + 7; else n = d + 1;
			n = Math.min(n, s.b); bins.push({ a: d, b: n, evs: L.evs.filter(e => e.d >= d && e.d < n) }); d = n;
		}
	}
	const max = Math.max(1, ...bins.map(b => b.evs.length)), avail = (lineY - hb) * Z - 34, bh = Math.max(2, Math.min(5, (avail - 6) / max - 1));
	const order = ['politik', 'gesellschaft', 'technik', 'kultur'];
	bins.forEach(b => {
		const x0 = sc.X(b.a), x1 = sc.X(b.b), w = Math.max(1 * k, x1 - x0 - 1 * k); let y = lineY - hb - 5 * k;
		[...b.evs].sort((p, q) => order.indexOf(p.cat) - order.indexOf(q.cat)).forEach(e => { y -= bh * k; c.fillStyle = PAL[CATS[e.cat].col][1]; c.fillRect(x0 + .5 * k, y, w, bh * k); y -= 1 * k; });
		b.top = y;
	});
	L._bins = bins; return lineY - hb - (5 + max * (bh + 1)) * k;
}

/* ── Zeichnen ── */
function drawD(c, CH, v, o = {}) {
	const Z = c.Z, mode = o.mode || modeOf(Z), L = o.L || layCard(CH, v, o), { sc, W, H, lineY } = L, k = mode === 'card' ? 1 : 1 / Z, hb = bandH(Z, mode);
	if (!o.bare) frame(c, { x: 0, y: 0, w: W, h: H, title: CH.title });
	else { rr(c, 0, 0, W, H, 8); c.fillStyle = WHITE; c.fill(); }
	lensBack(c, L, Z, mode);
	const cats = {}; L.evs.forEach(e => { cats[e.cat] = CATS[e.cat]; });
	const ordered = Object.fromEntries(['politik', 'gesellschaft', 'technik', 'kultur'].filter(x => cats[x]).map(x => [x, cats[x]]));
	if (!o.bare && Object.keys(ordered).length > 1) legendS(c, W - 20 * k, (mode === 'over' ? 12 : mode === 'label' ? 16 : 28) * k, ordered, k);
	/* Linie */
	const lw = Math.max(6, 3 * k); c.fillStyle = LINE; c.fillRect(sc.x0, lineY - lw / 2, sc.x1 - sc.x0, lw);
	if (!o.bare && mode !== 'over') { c.save(); c.setLineDash([5 * k, 4 * k]); c.strokeStyle = MUTED; c.lineWidth = 2 * k; c.beginPath(); c.moveTo(sc.x1, lineY); c.lineTo(sc.x1 + 30 * k, lineY); c.stroke(); c.restore(); txt(c, 'später', sc.x1 + 36 * k, lineY, 12 * k, { color: MUTED, always: mode !== 'card' }); }
	/* Epochen */
	const R = rowsBelow(L, Z, mode), P0 = CH.periods.filter(p => !p.lvl), P1 = CH.periods.filter(p => p.lvl);
	const clipX = x => Math.max(sc.x0, Math.min(sc.x1, x));
	const outNames = [];
	P0.forEach(p => {
		const a = clipX(sc.X(p.a)), b = clipX(sc.X(p.b)); if (b <= a) return; rr(c, a, lineY - hb, b - a, 2 * hb, 6 * k); c.fillStyle = PAL[p.col][1]; c.fill();
		const s = (mode === 'card' ? 14 : 11) * k; if (tw(c, p.t, s, 700) + 24 * k < b - a) txt(c, p.t, a + 12 * k, lineY + .5 * k, s, { wt: 700, color: WHITE, always: mode !== 'card' }); else outNames.push({ p, a, b });
	});
	const ticks = axisD(c, L, Z, mode, R);
	P1.forEach(p => { const a = clipX(sc.X(p.a)), b = clipX(sc.X(p.b)), yy = lineY + (p.lvl === 1 ? R.b1 : R.b2), col = PAL[p.col][1]; c.fillStyle = col; c.fillRect(a, yy - 1 * k, b - a, 2 * k); c.fillRect(a, yy - 6 * k, 2 * k, 8 * k); c.fillRect(b - 2 * k, yy - 6 * k, 2 * k, 8 * k); });
	lensJoints(c, L, Z, mode);
	/* Elemente und Stiele */
	const items = itemsFor(c, L, Z, mode);
	let hTop = null; if (mode === 'over') { hTop = histo(c, L, Z); items.forEach(i => { i.y = hTop - 8 * k - i.h; }); }
	items.forEach(it => stemD(c, L, it, Z, mode, hb, hTop, o));
	/* Beschriftungen mit weißem Grund: über den Stielen */
	ticks.filter(t => t.shown).forEach(t => plate(c, t.lab, sc.X(t.d), lineY + R.yr, (t.bold ? (mode === 'card' ? 13 : 11) : (mode === 'card' ? 12 : 11)) * k, { wt: t.bold ? 700 : 400, color: t.bold ? INK : MUTED, always: mode !== 'card', k }));
	P1.forEach(p => { const a = clipX(sc.X(p.a)), b = clipX(sc.X(p.b)), yy = lineY + (p.lvl === 1 ? R.b1 : R.b2), s = (mode === 'over' ? 10 : mode === 'card' ? 13 : 11) * k; plate(c, `${p.t} · ${p.label}`, (a + b) / 2, yy, s, { wt: 700, color: PAL[p.col][1], always: mode !== 'card', k }); });
	(L._lensLab || []).forEach(q => plate(c, q.t, q.x, lineY + R.yr, 11 * k, { wt: 700, color: INK, align: 'left', always: true, k }));
	outNames.forEach(({ p, a }) => plate(c, `${p.t} · ${p.label}`, a, lineY + R.b1, (mode === 'card' ? 13 : 11) * k, { wt: 700, color: PAL[p.col][1], align: 'left', always: mode !== 'card', k }));
	/* Gruppen-Klammern auf der Linie (D2) */
	if (mode !== 'over') L.groups.forEach(g => groupPill(c, L, g, k, o, hb));
	if (mode !== 'over') dotsD(c, L, Z, mode, hb, o, items);
	items.forEach(it => itemD(c, L, it, Z, mode, o));
	if (o.after) o.after(c, L, items, mode);
	return { W, H, L, items };
}
function legendS(c, xr, y, cats, k) {
	const items = Object.values(cats), s = 13 * k; let xx = xr - items.reduce((t, q) => t + tw(c, q.n, s) + 34 * k, 0) + 14 * k;
	items.forEach(q => { c.beginPath(); c.arc(xx + 6 * k, y, 6 * k, 0, 7); c.fillStyle = PAL[q.col][1]; c.fill(); txt(c, q.n, xx + 18 * k, y, s, { always: true }); xx += tw(c, q.n, s) + 34 * k; });
}
/* Stiel: von der Kartenkante kurz senkrecht, dann schräg zum Punkt. Alle Karten einer Reihe enden auf gleicher Höhe, daher kreuzen sich die Stiele nie */
/* Wie weit ist die Kante von der Linienmitte? Auf einer Epoche: halbe Bandhöhe, sonst halbe Linienstärke */
function edgeAt(L, d, k, hb) { return L.CH.periods.some(p => !p.lvl && d >= p.a && d <= p.b) ? hb : Math.max(3, 1.5 * k); }
function stemD(c, L, it, Z, mode, hb, hTop, o) {
	const k = mode === 'card' ? 1 : 1 / Z, ly = L.lineY, up = it.side === 'up', s = up ? -1 : 1, anc = o.anchor || 'edge';
	const grp = it.k === 'group' || it.g, tx = grp || it.cl ? it.cx : L.sc.X(it.e.d);
	const ax = Math.max(it.x + 12 * k, Math.min(it.x + it.w - 12 * k, tx)), ey = up ? it.y + it.h : it.y;
	const col = it.e ? PAL[CATS[it.e.cat].col][1] : INK;
	c.strokeStyle = o.hl && it.e && it.e.t === o.hl ? SEL : col; c.lineWidth = (o.hl && it.e && it.e.t === o.hl ? 2.5 : 1.5) * k;
	c.beginPath(); c.moveTo(ax, ey);
	if (mode === 'over') { c.lineWidth = 1 * k; c.lineTo(ax, ey + 4 * k); c.lineTo(tx, hTop - 2 * k); c.stroke(); return; }
	/* Der Stiel endet an der Kante von Linie oder Epoche (bzw. an der Gruppenklammer), nicht in der Mitte */
	const e = grp ? (anc === 'mid' ? 10 * k : edgeAt(L, it.a ?? it.g.a, k, hb) + 4 * k) : anc === 'mid' ? 0 : edgeAt(L, it.e.d, k, hb);
	c.lineTo(ax, ey - s * 8 * k); c.lineTo(tx, ly + s * Math.max(hb + 6 * k, e + 6 * k)); c.lineTo(tx, ly + s * e); c.stroke();
}
/* Anker. mid = Runde 6 (Kreis mittig auf der Linie), edge = Punkt auf der Kante (Empfehlung), notch = Kerbe quer durch die Epoche */
function dotsD(c, L, Z, mode, hb, o, items) {
	const { sc, lineY } = L, k = mode === 'card' ? 1 : 1 / Z, anc = o.anchor || 'edge', grouped = new Set(); L.groups.forEach(g => g.mem.forEach(e => grouped.add(e)));
	const side = new Map((items || []).filter(i => i.e).map(i => [i.e, i.side]));
	const evs = L.evs.filter(e => !grouped.has(e)), xs = evs.map(e => sc.X(e.d));
	evs.forEach((e, i) => {
		const x = xs[i], col = PAL[CATS[e.cat].col][1], big = e.k === 'big' || e.k === 'image', hl = o.hl === e.t, s = side.get(e) === 'dn' ? 1 : -1;
		const tight = ((i && (x - xs[i - 1]) * Z < 12) || (i < xs.length - 1 && (xs[i + 1] - x) * Z < 12)) && !big;
		const ed = edgeAt(L, e.d, k, hb), onB = ed === hb;
		if (anc === 'mid') {
			if (tight) { c.fillStyle = WHITE; c.fillRect(x - 2.5 * k, lineY - 10 * k, 5 * k, 20 * k); c.fillStyle = col; c.fillRect(x - 1.5 * k, lineY - 9 * k, 3 * k, 18 * k); return; }
			const r = (mode === 'card' ? (big ? 9 : 7) : 5) * k, ring = (mode === 'card' ? 3 : 2) * k;
			if (onB) { c.beginPath(); c.arc(x, lineY, r + ring / 2 + 2 * k, 0, 7); c.fillStyle = WHITE; c.fill(); }
			c.beginPath(); c.arc(x, lineY, r, 0, 7); c.fillStyle = WHITE; c.fill(); c.strokeStyle = hl ? SEL : col; c.lineWidth = ring; c.stroke();
			if (hl) { c.beginPath(); c.arc(x, lineY, r + 6 * k, 0, 7); c.strokeStyle = SEL; c.lineWidth = 2 * k; c.stroke(); }
			return;
		}
		if (anc === 'notch') {
			/* Kerbe: 2 breit, quer durch Linie bzw. Epoche, mit 1 weißem Rand; ragt 4 zur Kartenseite hinaus */
			const t = Math.max(ed, 3 * k), y0 = lineY - t - (s < 0 ? 4 * k : 0), y1 = lineY + t + (s > 0 ? 4 * k : 0), w = (big ? 3 : 2) * k;
			c.fillStyle = WHITE; c.fillRect(x - w / 2 - 1 * k, y0, w + 2 * k, y1 - y0); c.fillStyle = hl ? SEL : col; c.fillRect(x - w / 2, y0, w, y1 - y0); return;
		}
		/* Kante: gefüllter Punkt in Kategoriefarbe, Mitte genau auf der Kante, weißer Rand 1,5. Liegt höchstens zur Hälfte auf der Epoche */
		const cy = lineY + s * ed;
		if (tight) { c.fillStyle = WHITE; c.fillRect(x - 2.5 * k, cy - (s < 0 ? 9 : 1) * k, 5 * k, 10 * k); c.fillStyle = hl ? SEL : col; c.fillRect(x - 1.5 * k, cy - (s < 0 ? 8 : 0) * k, 3 * k, 8 * k); return; }
		const r = (mode === 'card' ? (big ? 6 : 4.5) : 3.5) * k;
		c.beginPath(); c.arc(x, cy, r + 1.5 * k, 0, 7); c.fillStyle = WHITE; c.fill();
		c.beginPath(); c.arc(x, cy, r, 0, 7); c.fillStyle = hl ? SEL : col; c.fill();
		if (hl) { c.beginPath(); c.arc(x, cy, r + 5 * k, 0, 7); c.strokeStyle = SEL; c.lineWidth = 2 * k; c.stroke(); }
	});
}
/* Gruppe (D2): mid = weiße Klammer auf der Linie; sonst schmale Klammer an der Kante, Mitglieder als kurze Striche */
function groupPill(c, L, g, k, o, hb) {
	const { sc, lineY } = L, a = sc.X(g.a) - 9 * k, b = sc.X(g.b) + 9 * k, on = o.openGroup === g.a;
	if ((o.anchor || 'edge') === 'mid') {
		const h = 20 * k; rr(c, a, lineY - h / 2, b - a, h, h / 2); c.fillStyle = WHITE; c.fill(); c.strokeStyle = on ? SEL : INK; c.lineWidth = (on ? 2.5 : 1.5) * k; c.stroke();
		g.mem.forEach(e => { const x = sc.X(e.d); c.fillStyle = PAL[CATS[e.cat].col][1]; c.fillRect(x - 1.5 * k, lineY - 6 * k, 3 * k, 12 * k); }); return;
	}
	const y = lineY - edgeAt(L, g.a, k, hb) - 5 * k;
	rr(c, a, y - 1 * k, b - a, 6 * k, 3 * k); c.fillStyle = WHITE; c.fill(); rr(c, a, y, b - a, 4 * k, 2 * k); c.fillStyle = on ? SEL : INK; c.fill();
	g.mem.forEach(e => { const x = sc.X(e.d); c.fillStyle = WHITE; c.fillRect(x - 2 * k, y - 6 * k, 4 * k, 7 * k); c.fillStyle = PAL[CATS[e.cat].col][1]; c.fillRect(x - 1 * k, y - 5 * k, 2 * k, 6 * k); });
}
/* Kompakte Karte (D-d): 140 × 64, Symbol + Datum, Titel bis 2 Zeilen */
function compactCard(c, p, CH, o = {}) {
	const { e, x, y, w, h } = p, col = PAL[CATS[e.cat].col];
	withShadow(c, { y: 1, blur: 2, a: .10 }, () => { rr(c, x, y, w, h, 8); c.fillStyle = WHITE; c.fill(); });
	withShadow(c, { y: 5, blur: 14, a: .09 }, () => { rr(c, x, y, w, h, 8); c.fillStyle = WHITE; c.fill(); });
	rr(c, x, y, w, h, 8); c.strokeStyle = rgba(col[1], .22); c.lineWidth = 1; c.stroke();
	if (readable(c, 12)) { icon(c, e.i || 'circle', x + 10, y + 9, 14, col[1]); txt(c, evDate(CH, e.d), x + 29, y + 16, 12, { color: MUTED }); drawText(c, e.t, { x: x + 10, y: y + 27, w: w - 20, h: 32 }, { size: 13, wt: 700, align: 'left', valign: 'top', fixed: true, lh: 1.2 }); }
}
function groupCard(c, L, g, o = {}) {
	const { x, y, w, h } = g, CH = L.CH;
	for (const d of [8, 4]) { rr(c, x + d, y - d, w, h, 8); c.fillStyle = WHITE; c.fill(); c.strokeStyle = rgba(PAL.grau[1], .35); c.lineWidth = 1; c.stroke(); }
	withShadow(c, { y: 5, blur: 14, a: .09 }, () => { rr(c, x, y, w, h, 8); c.fillStyle = WHITE; c.fill(); });
	rr(c, x, y, w, h, 8); c.strokeStyle = rgba(INK, .35); c.lineWidth = 1; c.stroke();
	if (!readable(c, 12)) return;
	icon(c, 'cards', x + 12, y + 12, 16, INK); txt(c, spanTxt(CH, g.a, g.b, true), x + 34, y + 20, 12, { color: MUTED, maxW: w - 46 });
	txt(c, `${g.mem.length} Ereignisse`, x + 12, y + 44, 15, { wt: 700 });
	g.mem.slice(0, 3).forEach((e, i) => { const yy = y + 66 + i * 20; c.beginPath(); c.arc(x + 17, yy, 4, 0, 7); c.fillStyle = PAL[CATS[e.cat].col][1]; c.fill(); txt(c, e.t, x + 28, yy, 13, { maxW: w - 40 }); });
	if (g.mem.length > 3) { const yy = y + h - 20; txt(c, `+ ${g.mem.length - 3} weitere · aufklappen`, x + 12, yy, 12, { wt: 700, color: SEL }); }
	if (o.selGroup === g.a) selection(c, x, y, w, h, { r: 8 });
}
function itemD(c, L, it, Z, mode, o) {
	const k = 1 / Z, CH = L.CH;
	if (mode === 'card') {
		if (it.k === 'group') return groupCard(c, L, it, o);
		if (o.draft && it.e === o.draft) return draftCompact(c, it, CH, o);
		if (it.kind === 'compact') compactCard(c, it, CH); else evCard(c, it);
		if (o.sel === it.e.t) selection(c, it.x, it.y, it.w, it.h, { r: 8 });
		return;
	}
	if (it.k === 'chip') {
		rr(c, it.x, it.y, it.w, it.h, it.h / 2); c.fillStyle = o.chipOn ? SEL : INK; c.fill();
		txt(c, it.t, it.x + it.w / 2, it.y + it.h / 2 + .5 * k, 12 * k, { wt: 700, color: WHITE, align: 'center', always: true }); return;
	}
	if (it.k === 'olab') { plate(c, it.t, it.x + 4 * k, it.y + it.h / 2, 12 * k, { wt: 700, align: 'left', always: true, k }); return; }
	/* Etikett: Titel und Datum in Bildschirmgröße, Bild als Vorschau */
	const e = it.e; let tx = it.x + 4 * k;
	c.fillStyle = WHITE; c.fillRect(it.x, it.y, it.w, it.h);
	if (e.img) { const ih = 26 * k, iw = ih / IMGR[e.img]; picture(c, e.img, tx, it.y + 2 * k, Math.min(iw, 40 * k), ih, 3 * k); tx += 46 * k; }
	txt(c, it.t, tx, it.y + 9 * k, 12 * k, { wt: 700, always: true, color: o.hl === e.t ? SEL : INK }); txt(c, it.dt, tx, it.y + 23 * k, 11 * k, { color: MUTED, always: true });
	if (o.sel === e.t) selection(c, it.x, it.y, it.w, it.h, { r: 4 });
}
/* Neue Karte beim Anlegen: kompakt, Name im Eingabefeld */
function draftCompact(c, it, CH, o) {
	const { x, y, w, h } = it, z = c.Z;
	withShadow(c, { y: 5, blur: 14, a: .12 }, () => { rr(c, x, y, w, h, 8); c.fillStyle = WHITE; c.fill(); }); rr(c, x, y, w, h, 8); c.strokeStyle = SEL; c.lineWidth = 2 / z; c.stroke();
	txt(c, evDate(CH, it.e.d), x + 10, y + 15, 12, { color: MUTED }); if (o.typed != null) editField(c, x + 6, y + 26, w - 12, 30, o.typed, { size: 13 });
}
Object.assign(window, { DV, modeOf, layCard, drawD, itemsFor, rowsBelow, bandH, ticksOf, compactCard, groupCard, evDate, fan, pav, cut, histo });
