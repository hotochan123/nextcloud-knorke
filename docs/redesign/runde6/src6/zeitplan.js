/* Runde 6 · Zeitplan: Daten, Achse, Varianten Z0–Z3. Alles in Leinwand-Einheiten, Ursprung = Innenecke oben links. */
/* ── Datum (Tageszahl seit 1970, UTC) ── */
const D = (y, m, d) => Math.round(Date.UTC(y, m - 1, d) / 864e5);
const DT = n => new Date(n * 864e5);
const MON_S = ['Jan.', 'Feb.', 'März', 'Apr.', 'Mai', 'Juni', 'Juli', 'Aug.', 'Sept.', 'Okt.', 'Nov.', 'Dez.'];
const MON_L = ['Januar', 'Februar', 'März', 'April', 'Mai', 'Juni', 'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember'];
const fmt = (n, y = true) => { const d = DT(n); return `${d.getUTCDate()}. ${MON_S[d.getUTCMonth()]}${y ? ' ' + d.getUTCFullYear() : ''}`; };
const fmtRange = (a, b) => { const A = DT(a), B = DT(b); return A.getUTCMonth() === B.getUTCMonth() ? `${A.getUTCDate()}.–${B.getUTCDate()}. ${MON_S[B.getUTCMonth()]}` : `${fmt(a, false)} – ${fmt(b, false)}`; };
const weeksOf = (a, b) => Math.max(1, Math.round((b - a + 3) / 7));
const durTxt = (a, b, unit = 'week', short) => { if (unit === 'day') { const n = b - a + 1; return `${n} ${short ? 'T.' : n === 1 ? 'Tag' : 'Tage'}`; } const w = weeksOf(a, b); return short ? `${w} Wo.` : `${w} ${w === 1 ? 'Woche' : 'Wochen'}`; };
const isoWeek = n => { const d = DT(n), wd = (d.getUTCDay() + 6) % 7, th = n - wd + 3, y = DT(th).getUTCFullYear(); return 1 + Math.floor((th - D(y, 1, 1)) / 7); };
const endEx = e => (DT(e).getUTCDay() === 5 ? e + 3 : e + 1); /* Ende eines Arbeitstags-Balkens (Fr → Mo) */

/* ── Beispiel §7: „Website-Relaunch", Woche, 16 Wochen ab 5. Jan. 2027 (Achse beginnt am Montag 4. Jan. = KW 1) ── */
function makePlan() {
	return {
		title: 'Website-Relaunch', start: D(2027, 1, 4), unit: 'week', n: 16, today: D(2027, 2, 1),
		rows: [
			{ name: 'Konzept', col: 'hellblau', bars: [{ t: 'Anforderungen sammeln', s: D(2027, 1, 4), e: D(2027, 1, 15), p: 100, who: ['JW', 'tuerkis'] }, { t: 'Zielgruppen-Workshop', s: D(2027, 1, 18), e: D(2027, 1, 22), p: 100, who: ['AA', 'indigo'] }] },
			{ name: 'Design', col: 'rosa', bars: [{ t: 'Wireframes', s: D(2027, 1, 18), e: D(2027, 2, 5), p: 60, who: ['LM', 'rosa'] }, { t: 'Visuelles Design', s: D(2027, 2, 8), e: D(2027, 2, 26), who: ['LM', 'rosa'] }], ms: [{ t: 'Design-Abnahme', d: D(2027, 3, 5) }] },
			{ name: 'Entwicklung', col: 'salbei', bars: [{ t: 'Frontend-Umsetzung', s: D(2027, 3, 8), e: D(2027, 4, 9), who: ['TK', 'salbei'] }] },
			{ name: 'Inhalte', col: 'gelb', bars: [{ t: 'Texte und Bilder', s: D(2027, 2, 15), e: D(2027, 3, 19), who: ['AA', 'indigo'] }, { t: 'Schulung Redaktion', s: D(2027, 3, 29), e: D(2027, 4, 16), who: ['AA', 'indigo'] }] },
			{ name: 'Test', col: 'orange', bars: [{ t: 'Nutzertests', s: D(2027, 4, 12), e: D(2027, 4, 23), who: ['JW', 'tuerkis'] }] },
			{ name: 'Launch', col: 'lila', bars: [], ms: [{ t: 'Go-live', d: D(2027, 4, 23), all: true }] },
		],
		deps: [['Visuelles Design', 'Frontend-Umsetzung'], ['Frontend-Umsetzung', 'Nutzertests']],
	};
}
/* Einheiten der Achse: Liste der Anfangstage + Ende */
function unitsOf(P) {
	const out = []; let d = P.start;
	if (P.unit === 'week' || P.unit === 'day') { const step = P.unit === 'week' ? 7 : 1; for (let i = 0; i <= P.n; i++) out.push(d + i * step); }
	else { const s = DT(d); let y = s.getUTCFullYear(), m = s.getUTCMonth(); const k = P.unit === 'quarter' ? 3 : 1; for (let i = 0; i <= P.n; i++) { out.push(D(y, m + 1, 1)); m += k; if (m > 11) { m -= 12; y++; } } }
	return out;
}
const VZ = {
	Z0: { head: 48, axisH: 56, rowH: 100, barH: 40, U: 80, barR: 20 },
	Z1: { head: 176, axisH: 64, rowH: 80, barH: 48, U: 80, barR: 8, foot: 44 },
	Z2: { table: [200, 84, 84, 72], axisH: 64, rowH: 40, barH: 22, U: 64, barR: 4, foot: 40 },
	Z3: { head: 0, axisH: 76, rowH: 104, gap: 8, barH: 40, U: 80, barR: 20, pad: 12, foot: 44 },
};
function planLayout(P, v, o = {}) {
	const S = { ...VZ[v], ...(o.geo || {}) }, U = S.U, units = unitsOf(P);
	const left = S.table ? S.table.reduce((a, b) => a + b, 0) : S.head + (S.pad || 0);
	const xOf = n => { let i = 0; while (i < units.length - 2 && n >= units[i + 1]) i++; const a = units[i], b = units[i + 1]; return left + (i + Math.max(-1, Math.min(2, (n - a) / (b - a)))) * U; };
	const L = { v, S, U, units, left, xOf, W: left + (units.length - 1) * U, rows: [], bars: [], ms: [] };
	let y = S.axisH;
	if (v === 'Z2') {
		/* Gantt: eine Zeile je Phase (mit Sammelbalken) und je Vorgang */
		P.rows.forEach((r, ri) => {
			const items = [...r.bars.map(b => ({ b, k: 'bar' })), ...(r.ms || []).map(m => ({ b: m, k: 'ms' }))].sort((a, b) => (a.b.s ?? a.b.d) - (b.b.s ?? b.b.d));
			L.rows.push({ r, ri, y, h: S.rowH, phase: true }); y += S.rowH;
			items.forEach(it => { const row = { r, ri, y, h: S.rowH, item: it }; L.rows.push(row); if (it.k === 'bar') L.bars.push({ b: it.b, r, x: xOf(it.b.s), w: xOf(endEx(it.b.e)) - xOf(it.b.s), y: y + (S.rowH - S.barH) / 2, h: S.barH }); else L.ms.push({ m: it.b, r, x: xOf(it.b.d + .5), y: y + S.rowH / 2 }); y += S.rowH; });
		});
	} else {
		P.rows.forEach((r, ri) => {
			const h = r.h || S.rowH; L.rows.push({ r, ri, y, h });
			const by = v === 'Z3' ? y + 36 : y + (h - S.barH) / 2;
			r.bars.forEach(b => L.bars.push({ b, r, x: xOf(b.s), w: xOf(endEx(b.e)) - xOf(b.s), y: by, h: S.barH }));
			(r.ms || []).forEach(m => L.ms.push({ m, r, x: xOf(m.d + .5), y: v === 'Z3' ? by + S.barH / 2 : y + h / 2 }));
			y += h + (S.gap || 0);
		});
		if (S.gap) y -= S.gap;
	}
	/* Platz rechts vom Balken bis zum nächsten Objekt der Zeile (für Namen, die nicht hineinpassen) */
	L.bars.forEach(b => { const nx = [...L.bars.filter(q => q.r === b.r && q.y === b.y && q.x > b.x).map(q => q.x), ...L.ms.filter(m => m.r === b.r && m.x > b.x + b.w).map(m => m.x - 16)]; b.nextX = Math.min(L.W - 6, ...nx); });
	L.H = y + (o.edit && S.foot ? S.foot : 0) + (v === 'Z3' ? 12 : 0);
	L.bodyBottom = y;
	return L;
}
const findBar = (L, t) => L.bars.find(b => b.b.t === t);

/* ── Achse ── */
function axis(c, P, L, v, o) {
	const { units, xOf, U, left, S } = L, AH = S.axisH;
	if (v === 'Z0') {
		c.fillStyle = '#e9e9e7'; c.fillRect(left, 0, L.W - left, AH);
		units.slice(0, -1).forEach((u, i) => { const x = left + i * U, d = DT(u); if (i === 0 || d.getUTCDate() <= 7) txt(c, `${MON_S[d.getUTCMonth()]} ${d.getUTCFullYear()}`, x + 6, 14, 11, { wt: 700 }); txt(c, fmt(u, false), x + 6, 37, 11); });
		return;
	}
	const monthStarts = []; for (let d = DT(units[0]), y = d.getUTCFullYear(), m = d.getUTCMonth(); ; m++) { const n = D(y, m + 1, 1); if (n > units[units.length - 1]) break; monthStarts.push(n); }
	const mx = n => Math.max(left, xOf(n));
	if (v === 'Z3') {
		/* Monate als große Wörter, ungerade Monate leicht getönt bis zum Boden */
		monthStarts.forEach((n, i) => { const x0 = mx(n), x1 = i + 1 < monthStarts.length ? mx(monthStarts[i + 1]) : L.W; if (i % 2) { c.fillStyle = 'rgba(25,27,29,.035)'; c.fillRect(x0, 0, x1 - x0, L.bodyBottom); } const d = DT(n); if (x1 - x0 >= 48) txt(c, MON_L[d.getUTCMonth()] + (i === 0 || d.getUTCMonth() === 0 ? ' ' + d.getUTCFullYear() : ''), x0 + 12, 22, 17, { wt: 700, maxW: x1 - x0 - 16 }); });
		units.slice(0, -1).forEach((u, i) => txt(c, 'KW ' + isoWeek(u), left + i * U + U / 2, 52, 11, { color: MUTED, align: 'center' }));
		return;
	}
	/* Z1 / Z2: Monatszeile 28 + Einheitenzeile 36, Monatsgrenzen kräftiger, Einheiten haarfein */
	c.fillStyle = WHITE; c.fillRect(left, 0, L.W - left, AH);
	const wl = 1 / c.Z;
	units.slice(1, -1).forEach((u, i) => { const x = left + (i + 1) * U; c.fillStyle = 'rgba(224,224,221,.75)'; c.fillRect(x - wl / 2, 30, wl, L.bodyBottom - 30); });
	monthStarts.forEach((n, i) => { const x0 = mx(n), x1 = i + 1 < monthStarts.length ? mx(monthStarts[i + 1]) : L.W, d = DT(n); if (x0 > left) { c.fillStyle = 'rgba(111,111,109,.45)'; c.fillRect(x0 - wl / 2, 0, wl, L.bodyBottom); } if (x1 - x0 >= 48) txt(c, MON_L[d.getUTCMonth()] + (i === 0 || d.getUTCMonth() === 0 ? ' ' + d.getUTCFullYear() : ''), x0 + 10, 16, 14, { wt: 700, maxW: x1 - x0 - 14 }); });
	units.slice(0, -1).forEach((u, i) => { const x = left + i * U; if (P.unit === 'week') { txt(c, DT(u).getUTCDate() + '.', x + 8, 46, 13); txt(c, 'KW ' + isoWeek(u), x + U - 8, 46, 11, { color: MUTED, align: 'right' }); } else if (P.unit === 'month') txt(c, MON_S[DT(u).getUTCMonth()], x + 8, 46, 13); else if (P.unit === 'quarter') txt(c, 'Q' + (Math.floor(DT(u).getUTCMonth() / 3) + 1), x + 8, 46, 13); else txt(c, String(DT(u).getUTCDate()), x + U / 2, 46, 12, { align: 'center' }); });
	c.fillStyle = HAIR; c.fillRect(0, AH - wl, L.W, wl);
	/* Einheit direkt am Achsenkopf umschalten (Z-g): nur im Bearbeiten sichtbar */
	if (o.edit && v !== 'Z0') unitChip(c, (S.table ? S.table[0] + S.table[1] + S.table[2] + S.table[3] : S.head) - 8, AH / 2, P.unit, o);
}
const UNIT_N = { day: 'Tag', week: 'Woche', month: 'Monat', quarter: 'Quartal' };
function unitChip(c, xr, cy, unit, o = {}) {
	const z = c.Z, t = UNIT_N[unit], s = 13 / z; font(c, s, 700); const w = c.measureText(t).width + 40 / z, h = 32 / z;
	rr(c, xr - w, cy - h / 2, w, h, 8 / z); c.fillStyle = o.chipOn ? SEL : '#ededeb'; c.fill();
	txt(c, t, xr - w + 12 / z, cy + .5 / z, 13 / z, { wt: 700, color: o.chipOn ? WHITE : INK, always: true }); icon(c, 'caret-down', xr - 24 / z, cy - 7 / z, 14 / z, o.chipOn ? WHITE : INK);
	return { x: xr - w, y: cy - h / 2, w, h };
}

/* ── Balken je Variante ── */
function barText(c, b, x, y, w, h, v, col) {
	const name = b.b.t, d = fmtRange(b.b.s, b.b.e) + (b.b.p != null && v !== 'Z2' ? ` · ${b.b.p} %` : '');
	if (v === 'Z0') { const s = Math.max(9, Math.min(13, 13 - (name.length - 10) * .25)); txt(c, name, x + 10, y + h / 2, s); return; }
	if (v === 'Z2') return;
	const nw = tw(c, name, 14, 700), dw = tw(c, d, 12);
	const inside = nw + 24 + (v === 'Z3' && b.b.who ? 30 : 0) <= w && dw + 24 <= w;
	if (v === 'Z3') {
		const tx = inside ? x + 14 : x + w + 10, room = (b.nextX ?? 1e9) - tx - 6;
		if (inside) {
			/* Text zweimal, je mit Clip: weiß auf dem erledigten Teil, schwarz auf dem offenen */
			const done = w * (b.b.p || 0) / 100;
			c.save(); c.beginPath(); c.rect(x, y, done, h); c.clip(); txt(c, name, tx, y + h / 2, 14, { wt: 700, color: WHITE }); c.restore();
			c.save(); c.beginPath(); c.rect(x + done, y, w - done, h); c.clip(); txt(c, name, tx, y + h / 2, 14, { wt: 700 }); c.restore();
		} else if (room > 40) txt(c, name, tx, y + h / 2, 14, { wt: 700, maxW: room });
		const dx = inside ? x + w + 10 : tx, dr = (b.nextX ?? 1e9) - dx - 6; if (dr > 40) txt(c, fmtRange(b.b.s, b.b.e), dx, inside ? y + h / 2 : y + h + 12, 12, { color: MUTED, maxW: dr });
		return;
	}
	if (inside) { txt(c, name, x + 12, y + h / 2 - 8, 14, { wt: 700 }); txt(c, d, x + 12, y + h / 2 + 10, 12); }
	else { const room = (b.nextX ?? 1e9) - (x + w + 10) - 6; if (room >= Math.min(nw, 60)) { txt(c, name, x + w + 10, y + h / 2 - 8, 14, { wt: 700, maxW: room }); txt(c, d, x + w + 10, y + h / 2 + 10, 12, { color: MUTED, maxW: room }); } else if (w >= 44) txt(c, name, x + 8, y + h / 2, 12, { wt: 700, maxW: w - 12 }); }
	void col;
}
function drawBar(c, b, v, o) {
	const { x, y, w, h } = b, cn = b.b.col || b.r.col, col = PAL[cn], S = VZ[v], r = Math.min(S.barR, h / 2, w / 2);
	if (o.flat) { rr(c, x, y, w, h, r); c.fillStyle = v === 'Z3' ? col[1] : col[0]; c.fill(); return; }
	if (v === 'Z0') { rr(c, x, y, w, h, r); c.fillStyle = col[0]; c.fill(); c.strokeStyle = '#0275a9'; c.lineWidth = 1; c.stroke(); barText(c, b, x, y, w, h, v); return; }
	if (v === 'Z3') {
		rr(c, x, y, w, h, r); c.fillStyle = WHITE; c.fill();
		const done = w * (b.b.p || 0) / 100; if (done) { c.save(); rr(c, x, y, w, h, r); c.clip(); c.fillStyle = col[1]; c.fillRect(x, y, done, h); c.restore(); }
		rr(c, x + 1, y + 1, w - 2, h - 2, r - 1); c.strokeStyle = col[1]; c.lineWidth = 2; c.stroke();
		barText(c, b, x, y, w, h, v);
		if (b.b.who && readable(c, 11)) avatar(c, x + w - 4 - 14 + (w < 70 ? 30 : 0) , y + h / 2, 14, b.b.who[0], b.b.who[1]);
		return;
	}
	/* Z1, Z2: helle Fläche, Kante im kräftigen Ton (wie Formen F4), Fortschritt als dunklere Teilfüllung */
	rr(c, x, y, w, h, r); c.fillStyle = col[0]; c.fill();
	if (b.b.p) { c.save(); rr(c, x, y, w, h, r); c.clip(); c.fillStyle = rgba(col[1], .32); c.fillRect(x, y, w * b.b.p / 100, h); c.restore(); }
	rr(c, x, y, w, h, r); c.strokeStyle = col[1]; c.lineWidth = 1.5; c.stroke();
	barText(c, b, x, y, w, h, v);
}
function drawMs(c, m, v, L, o) {
	const s = v === 'Z0' ? 16 : v === 'Z2' ? 9 : 11, { x, y } = m, col = v === 'Z0' ? '#5165d3' : INK;
	if ((v === 'Z3' || o.msAll) && m.m.all && !o.flat) {
		/* Meilenstein über alle Zeilen (Z-h) */
		c.save(); c.setLineDash([6, 5]); c.strokeStyle = INK; c.lineWidth = 1.5; c.beginPath(); c.moveTo(x, v === 'Z3' ? L.S.axisH - 8 : L.S.axisH); c.lineTo(x, L.bodyBottom); c.stroke(); c.restore();
		if (v === 'Z3') { const t = `${m.m.t} · ${fmt(m.m.d, false)}`, w = tw(c, t, 12, 700) + 20; rr(c, x - w, L.S.axisH - 22, w, 24, 12); c.fillStyle = INK; c.fill(); txt(c, t, x - w + 10, L.S.axisH - 10, 12, { wt: 700, color: WHITE }); }
	}
	c.beginPath(); c.moveTo(x, y - s); c.lineTo(x + s, y); c.lineTo(x, y + s); c.lineTo(x - s, y); c.closePath(); c.fillStyle = col; c.fill();
	if (o.flat) return;
	if (v !== 'Z0') { c.strokeStyle = WHITE; c.lineWidth = 2; c.stroke(); }
	if (v === 'Z0') { txt(c, m.m.t, x, y - s - 12, 13, { align: 'center' }); return; }
	if (v === 'Z2') return;
	const name = m.m.t, dd = fmt(m.m.d, false), nw = Math.max(tw(c, name, 14, 700), tw(c, dd, 12)), right = x + s + 8 + nw < L.W - 4;
	const tx = right ? x + s + 8 : x - s - 8, al = right ? 'left' : 'right';
	txt(c, name, tx, y - 8, 14, { wt: 700, align: al }); txt(c, dd, tx, y + 10, 12, { color: MUTED, align: al });
}
function drawToday(c, P, L, v, part = 'all') {
	if (P.today < L.units[0] || P.today >= L.units[L.units.length - 1]) return;
	const x = L.xOf(P.today + .5), col = v === 'Z0' ? '#c43e45' : PAL.koralle[1];
	if (part !== 'flag') { c.fillStyle = col; c.fillRect(x - 1, v === 'Z0' ? 0 : -6, 2, L.bodyBottom + (v === 'Z0' ? 0 : 6)); }
	if (v === 'Z0' || part === 'line') return;
	c.fillStyle = col; c.fillRect(x - 1, -8, 2, 8);
	/* Beschriftung sitzt wie ein Fähnchen auf der Oberkante, so verdeckt sie keine Achsenschrift */
	const t = 'Heute', w = tw(c, t, 12, 700) + 16; rr(c, x - w / 2, -26, w, 20, 10); c.fillStyle = col; c.fill(); txt(c, t, x, -16, 12, { wt: 700, color: WHITE, align: 'center' });
}
function drawDeps(c, P, L, v) {
	const VS = { corner: 10, defEnd: 'triangle' };
	for (const [a, b] of P.deps || []) {
		const A = findBar(L, a), B = findBar(L, b); if (!A || !B) continue;
		const bad = B.b.s < endEx(A.b.e) - 3;
		connector(c, { a: { x: A.x + A.w, y: A.y + A.h / 2, dx: 1, dy: 0 }, b: { x: B.x, y: B.y + B.h / 2, dx: -1, dy: 0 }, color: bad ? PAL.koralle[1] : LINE, dash: bad ? 'dash' : null, pts: depPts(A, B) }, VS);
		if (bad && readable(c, 12)) { const mx = B.x - 4; icon(c, 'warning', mx - 30, B.y - 26, 20, PAL.koralle[1]); }
	}
}
function depPts(A, B) {
	const ax = A.x + A.w, ay = A.y + A.h / 2, bx = B.x, by = B.y + B.h / 2;
	if (bx - ax >= 32) { const mx = ax + Math.min(16, (bx - ax) / 2); return [[ax, ay], [mx, ay], [mx, by], [bx, by]]; }
	/* Nachfolger beginnt zu früh: Bogen nach unten und zurück */
	const my = Math.max(A.y + A.h, B.y) + (by > ay ? -6 : 6) + (by > ay ? (B.y - (A.y + A.h)) / 2 : 0);
	return [[ax, ay], [ax + 14, ay], [ax + 14, my], [bx - 14, my], [bx - 14, by], [bx, by]];
}

/* ── Zeitplan zeichnen ── */
function drawPlan(c, P, v, o = {}) {
	const L = planLayout(P, v, o), S = L.S, wl = 1 / c.Z;
	if (v === 'Z0') {
		rr(c, 0, 0, L.W, L.H, 6); c.fillStyle = WHITE; c.fill();
		c.fillStyle = '#e9e9e7'; c.fillRect(0, 0, S.head, L.H);
		axis(c, P, L, v, o);
		L.units.slice(1, -1).forEach((u, i) => { c.fillStyle = 'rgba(160,160,158,.45)'; c.fillRect(S.head + (i + 1) * S.U, 0, 1, L.H); });
		L.rows.forEach((R, i) => { if (i) { c.fillStyle = '#c9c9c6'; c.fillRect(0, R.y, L.W, 1); } c.save(); c.translate(S.head / 2, R.y + R.h / 2); c.rotate(-Math.PI / 2); txt(c, R.r.name, 0, 0, R.r.name.length > 9 ? 11 : 14, { wt: 700, align: 'center' }); c.restore(); });
		drawToday(c, P, L, v); drawDeps(c, P, L, v); L.bars.forEach(b => drawBar(c, b, v, o)); L.ms.forEach(m => drawMs(c, m, v, L, o));
		rr(c, 0, 0, L.W, L.H, 6); c.strokeStyle = '#8a8c8e'; c.lineWidth = 1.5; c.stroke();
		return L;
	}
	frame(c, { x: 0, y: 0, w: L.W, h: L.H, title: P.title, flat: o.flat });
	if (o.flat) {
		/* 10 %: nur Flächen. Zeilen als getönte Bänder, Balken als Farbblöcke, Meilensteine als Rauten */
		L.rows.forEach(R => { if (v !== 'Z2' || R.phase) { c.fillStyle = rgba(PAL[R.r.col][0], .45); c.fillRect(v === 'Z3' ? S.pad : 0, R.y, L.W - (v === 'Z3' ? 2 * S.pad : 0), R.h); } });
		L.bars.forEach(b => drawBar(c, b, v, o)); L.ms.forEach(m => drawMs(c, m, v, L, o));
		return L;
	}
	c.save(); rr(c, 0, 0, L.W, L.H, 8); c.clip();
	if (v === 'Z3') {
		L.rows.forEach(R => { rr(c, S.pad, R.y, L.W - 2 * S.pad, R.h, 10); c.fillStyle = rgba(PAL[R.r.col][0], .38); c.fill(); });
		axis(c, P, L, v, o);
		L.rows.forEach(R => { c.beginPath(); c.arc(S.pad + 18, R.y + 18, 5, 0, 7); c.fillStyle = PAL[R.r.col][1]; c.fill(); txt(c, R.r.name, S.pad + 30, R.y + 18, 15, { wt: 700 }); });
	} else {
		axis(c, P, L, v, o);
		if (v === 'Z1') {
			L.rows.forEach((R, i) => {
				if (i) { c.fillStyle = HAIR; c.fillRect(0, R.y - wl / 2, L.W, wl); }
				c.beginPath(); c.arc(20, R.y + R.h / 2, 5, 0, 7); c.fillStyle = PAL[R.r.col][1]; c.fill();
				drawText(c, R.r.name, { x: 34, y: R.y + 6, w: S.head - 46, h: R.h - 12 }, { size: 15, wt: 700, align: 'left', fixed: true, lh: 1.2 });
			});
			c.fillStyle = HAIR; c.fillRect(S.head - wl / 2, 0, wl, L.bodyBottom);
		} else {
			/* Z2: Tabelle links (Z-i) */
			const T = S.table, tx = [0, T[0], T[0] + T[1], T[0] + T[1] + T[2]], TW = T.reduce((a, b) => a + b, 0);
			['Vorgang', 'Start', 'Ende', 'Dauer'].forEach((h, i) => txt(c, h, tx[i] + (i ? 10 : 16), S.axisH - 18, 12, { wt: 700, color: MUTED }));
			L.rows.forEach(R => {
				if (R.phase) { c.fillStyle = rgba(PAL[R.r.col][0], .35); c.fillRect(0, R.y, L.W, R.h); }
				c.fillStyle = HAIR; c.fillRect(0, R.y + R.h - wl / 2, L.W, wl);
				if (R.phase) {
					icon(c, 'caret-down', 10, R.y + R.h / 2 - 8, 16, INK); c.beginPath(); c.arc(36, R.y + R.h / 2, 5, 0, 7); c.fillStyle = PAL[R.r.col][1]; c.fill();
					txt(c, R.r.name, 48, R.y + R.h / 2, 14, { wt: 700, maxW: T[0] - 54 });
					const sp = phaseSpan(R.r); if (sp) { txt(c, fmt(sp[0], false), tx[1] + 10, R.y + R.h / 2, 13, { wt: 700 }); txt(c, fmt(sp[1], false), tx[2] + 10, R.y + R.h / 2, 13, { wt: 700 }); txt(c, durTxt(sp[0], sp[1], 'week', true), tx[3] + 10, R.y + R.h / 2, 13, { wt: 700 }); }
				} else {
					const it = R.item.b, ms = R.item.k === 'ms';
					txt(c, it.t, 48, R.y + R.h / 2, 13, { maxW: T[0] - 54 });
					txt(c, fmt(ms ? it.d : it.s, false), tx[1] + 10, R.y + R.h / 2, 13);
					txt(c, ms ? '–' : fmt(it.e, false), tx[2] + 10, R.y + R.h / 2, 13, { color: ms ? MUTED : INK });
					txt(c, ms ? 'Meilenst.' : durTxt(it.s, it.e, 'week', true), tx[3] + 10, R.y + R.h / 2, ms ? 12 : 13, { color: ms ? MUTED : INK });
				}
			});
			tx.slice(1).concat([TW]).forEach(x => { c.fillStyle = HAIR; c.fillRect(x - wl / 2, S.axisH - 30, wl, L.bodyBottom - S.axisH + 30); });
			/* Sammelbalken der Phasen (Z-f) */
			L.rows.filter(R => R.phase).forEach(R => { const sp = phaseSpan(R.r); if (!sp) return; const x0 = L.xOf(sp[0]), x1 = L.xOf(endEx(sp[1])), yy = R.y + R.h / 2 - 4, col = PAL[R.r.col][1]; c.fillStyle = col; c.fillRect(x0, yy, x1 - x0, 8); c.beginPath(); c.moveTo(x0, yy); c.lineTo(x0 + 8, yy); c.lineTo(x0, yy + 14); c.closePath(); c.fill(); c.beginPath(); c.moveTo(x1, yy); c.lineTo(x1 - 8, yy); c.lineTo(x1, yy + 14); c.closePath(); c.fill(); });
			/* Name rechts vom Balken bleibt aus: er steht links in der Tabelle */
		}
	}
	drawToday(c, P, L, v, 'line');
	if (v !== 'Z3' || !o.noDeps) drawDeps(c, P, L, v);
	L.bars.forEach(b => { if (!(o.hide || []).includes(b.b.t)) drawBar(c, b, v, o); });
	L.ms.forEach(m => drawMs(c, m, v, L, o));
	if (v === 'Z2') L.bars.forEach(b => { if (b.b.p) txt(c, b.b.p + ' %', b.x + b.w + 8, b.y + b.h / 2, 12, { color: MUTED }); });
	if (o.edit && S.foot) addRow(c, L, v, o);
	c.restore();
	if (!o.flat) drawToday(c, P, L, v, 'flag');
	if (o.sel === 'plan') selection(c, 0, -40, L.W, L.H + 40, { r: 8 });
	return L;
}
function phaseSpan(r) { if (!r.bars.length) return null; return [Math.min(...r.bars.map(b => b.s)), Math.max(...r.bars.map(b => b.e))]; }
/* „+ Zeile" unten im Zeitplan: immer sichtbar beim Bearbeiten, nicht im Export */
function addRow(c, L, v, o) {
	const y = L.bodyBottom + (v === 'Z3' ? 6 : 0), h = L.S.foot - 4, x = v === 'Z3' ? L.S.pad : 0;
	if (o.hoverAdd) { rr(c, x + 4, y + 4, 140, h - 8, 8); c.fillStyle = '#e3eff6'; c.fill(); }
	icon(c, 'plus', x + 14, y + h / 2 - 8, 16, SEL); txt(c, 'Zeile', x + 36, y + h / 2, 14, { wt: 700, color: SEL });
}
/* Geisterbalken beim Überfahren einer leeren Stelle (Z-a) */
function ghostBar(c, L, ri, s, e, o = {}) {
	const R = L.rows.find(r => r.ri === ri && !r.phase), x = L.xOf(s), w = L.xOf(endEx(e)) - x, h = L.S.barH, y = L.v === "Z3" ? R.y + 36 : R.y + (R.h - h) / 2;
	rr(c, x, y, w, h, Math.min(L.S.barR, h / 2)); c.fillStyle = 'rgba(0,103,158,.07)'; c.fill(); c.setLineDash([5 / c.Z, 4 / c.Z]); c.strokeStyle = SEL; c.lineWidth = 1.5 / c.Z; c.stroke(); c.setLineDash([]);
	if (o.plus !== false) plusBtn(c, x + Math.min(w / 2, 24), y + h / 2, o);
	if (o.label) txt(c, o.label, x + 44, y + h / 2, 13, { color: SEL, wt: 700 });
	return { x, y, w, h };
}
Object.assign(window, { D, DT, fmt, fmtRange, durTxt, weeksOf, isoWeek, endEx, MON_S, MON_L, makePlan, planLayout, drawPlan, ghostBar, findBar, unitChip, UNIT_N, VZ, addRow });
