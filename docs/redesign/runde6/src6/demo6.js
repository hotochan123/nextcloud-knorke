/* Runde 6 · A0 Zum Ausprobieren: Zeitplan (Z1) und Zeitstrahl (C1) mit Maus, Stift oder Tastatur.
   Zeigt nur die Bedienung; gespeichert wird nichts. */
const DEMO = { P: null, sel: null, drag: null, hover: null, toast: null, CH: null, csel: null };
function demoReset() { DEMO.P = clone(PLAN); DEMO.CH = clone(CHR); DEMO.sel = DEMO.drag = DEMO.hover = DEMO.toast = DEMO.csel = null; }
const DZ = { z: .82, ox: 24, oy: 96 };
function unitIdx(L, x) { const i = Math.floor((x - L.left) / L.U); return Math.max(0, Math.min(L.units.length - 2, i)); }
function dayAt(L, x) { const i = unitIdx(L, x), f = Math.max(0, Math.min(1, (x - L.left) / L.U - i)); return Math.round(L.units[i] + f * (L.units[i + 1] - L.units[i])); }
const unitEnd = (L, i) => L.units[i + 1] - (DEMO.P.unit === 'week' ? 3 : 1);
function demoSpec() {
	const P = DEMO.P, cvW = 1360, L = planLayout(P, 'Z1', { edit: true }), h = Math.ceil(DZ.oy + L.H * DZ.z + 24);
	return { w: cvW, h, z: DZ.z, ox: DZ.ox, oy: DZ.oy, label: '', draw: c => {
		const LL = drawPlan(c, P, 'Z1', { edit: true, hoverAdd: DEMO.hover?.k === 'add' });
		const d = DEMO.drag, hv = DEMO.hover;
		if (d?.k === 'new') { const s = Math.min(d.s, d.e0), e = Math.max(d.e, d.e1); const g = ghostBar(c, LL, d.ri, s, e, { plus: false }); plakette(c, g.x + g.w / 2, g.y, `${fmtRange(s, e)} · ${durTxt(s, e)}`); }
		else if (hv?.k === 'ghost' && !d) ghostBar(c, LL, hv.ri, hv.s, hv.e);
		if (DEMO.sel) { const b = LL.bars.find(q => q.b === DEMO.sel); if (b) { selBar(c, LL, b.b.t); if (d && d.k !== 'new') plakette(c, b.x + b.w / 2, b.y - 4, `${fmtRange(b.b.s, b.b.e)} · ${durTxt(b.b.s, b.b.e)}`); } }
		c.save(); c.setTransform(c.DPR, 0, 0, c.DPR, 0, 0); c.Z = 1;
		if (DEMO.sel && !d) { const b = LL.bars.find(q => q.b === DEMO.sel); if (b) ctxbar(c, Math.max(12, DZ.ox + b.x * DZ.z - 40), Math.max(8, DZ.oy + b.y * DZ.z - 132), barCtx(b.b, { col: b.r.col })); }
		else ctxbar(c, 680, 8, planCtx({ unit: P.unit }), { align: 'center' });
		if (DEMO.toast) toast(c, 680, h - 60, DEMO.toast);
		c.restore();
	} };
}
function demoDraw() { const cv = document.getElementById('demo-plan'); if (!cv) return; const sp = demoSpec(); paint(cv, sp); cv.style.width = '100%'; cv.style.height = 'auto'; DEMO.spec = sp; }
function demoPos(e) { const cv = e.currentTarget, r = cv.getBoundingClientRect(), k = DEMO.spec.w / r.width; return [((e.clientX - r.left) * k - DZ.ox) / DZ.z, ((e.clientY - r.top) * k - DZ.oy) / DZ.z]; }
function demoHit(x, y) {
	const L = planLayout(DEMO.P, 'Z1', { edit: true });
	if (y > L.bodyBottom && y < L.bodyBottom + 44 && x < 160) return { k: 'add' };
	if (y > 0 && y < L.S.axisH && x > L.S.head - 120 && x < L.S.head) return { k: 'unit' };
	for (const b of L.bars) if (x >= b.x - 8 && x <= b.x + b.w + 8 && y >= b.y - 4 && y <= b.y + b.h + 4) return { k: x < b.x + 8 ? 'start' : x > b.x + b.w - 8 ? 'end' : 'move', b: b.b, L };
	const R = L.rows.find(r => y >= r.y && y < r.y + r.h); if (R && x > L.left && x < L.W) { const i = unitIdx(L, x); return { k: 'ghost', ri: R.ri, s: L.units[i], e: unitEnd(L, i), i, L }; }
	return null;
}
function demoInit() {
	const cv = document.getElementById('demo-plan'); if (!cv) return; if (!DEMO.P) demoReset(); demoDraw();
	cv.onpointermove = e => {
		const [x, y] = demoPos(e), d = DEMO.drag;
		if (d) {
			const L = d.L, i = unitIdx(L, x);
			if (d.k === 'new') { d.e = unitEnd(L, Math.max(i, d.i0)); d.s = L.units[Math.min(i, d.i0)]; }
			else { const b = d.b, delta = Math.round((dayAt(L, x) - d.day0) / (DEMO.P.unit === 'week' ? 7 : 30)); const step = n => DEMO.P.unit === 'week' ? n * 7 : 0;
				if (DEMO.P.unit === 'week') { if (d.k === 'move') { b.s = d.s0 + step(delta); b.e = d.e0 + step(delta); } else if (d.k === 'end') b.e = Math.max(b.s + 4, d.e0 + step(delta)); else b.s = Math.min(b.e - 4, d.s0 + step(delta)); }
				else { const ni = unitIdx(L, x); if (d.k === 'end') b.e = Math.max(b.s, unitEnd(L, ni)); else if (d.k === 'start') b.s = Math.min(b.e, L.units[ni]); else { const len = d.e0 - d.s0; b.s = L.units[ni]; b.e = b.s + len; } } }
			demoDraw(); return;
		}
		const h = demoHit(x, y); DEMO.hover = h; cv.style.cursor = !h ? 'default' : h.k === 'start' || h.k === 'end' ? 'ew-resize' : h.k === 'move' ? 'grab' : 'pointer'; demoDraw();
	};
	cv.onpointerleave = () => { DEMO.hover = null; demoDraw(); };
	cv.onpointerdown = e => {
		const [x, y] = demoPos(e), h = demoHit(x, y); DEMO.toast = null; if (e.pointerType === 'touch') return; /* Finger: nur schwenken (hier ohne Wirkung) */
		if (!h) { DEMO.sel = null; demoDraw(); return; }
		cv.setPointerCapture(e.pointerId);
		if (h.k === 'add') { const cols = ['tuerkis', 'koralle', 'indigo', 'sand']; DEMO.P.rows.push({ name: 'Zeile ' + (DEMO.P.rows.length + 1), col: cols[DEMO.P.rows.length % 4], bars: [] }); DEMO.toast = 'Zeile hinzugefügt. Doppelklick auf den Namen zum Umbenennen.'; demoDraw(); return; }
		if (h.k === 'unit') { demoUnit(); return; }
		if (h.k === 'ghost') { DEMO.drag = { k: 'new', ri: h.ri, i0: h.i, s: h.s, e: h.e, e0: h.e, e1: h.e, L: h.L }; DEMO.sel = null; demoDraw(); return; }
		DEMO.sel = h.b; DEMO.drag = { k: h.k, b: h.b, L: h.L, day0: dayAt(h.L, x), s0: h.b.s, e0: h.b.e }; demoDraw();
	};
	cv.onpointerup = () => {
		const d = DEMO.drag; DEMO.drag = null; if (!d) return;
		if (d.k === 'new') { const b = { t: 'Neuer Balken', s: d.s, e: d.e }; DEMO.P.rows[d.ri].bars.push(b); DEMO.sel = b; demoDraw(); demoRename(b); return; }
		demoDraw();
	};
	cv.ondblclick = e => { const [x, y] = demoPos(e), h = demoHit(x, y); if (h?.b) demoRename(h.b); };
	cv.onkeydown = e => {
		const b = DEMO.sel, all = DEMO.P.rows.flatMap(r => r.bars); if (!all.length) return;
		if (e.key === 'Tab') { e.preventDefault(); const i = all.indexOf(b); DEMO.sel = all[(i + (e.shiftKey ? -1 : 1) + all.length) % all.length]; demoDraw(); return; }
		if (!b) return; const st = DEMO.P.unit === 'week' ? 7 : 30;
		if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') { e.preventDefault(); const k = e.key === 'ArrowRight' ? st : -st; if (e.shiftKey) b.e = Math.max(b.s + 4, b.e + k); else { b.s += k; b.e += k; } demoDraw(); }
		if (e.key === 'Enter') { e.preventDefault(); demoRename(b); }
		if (e.key === 'Delete' || e.key === 'Backspace') { DEMO.P.rows.forEach(r => r.bars = r.bars.filter(q => q !== b)); DEMO.sel = null; DEMO.toast = 'Balken gelöscht. Rückgängig mit Strg+Z (hier nicht nachgebaut).'; demoDraw(); }
		if (e.key === 'Escape') { DEMO.sel = null; demoDraw(); }
	};
}
function demoUnit() {
	const P = DEMO.P, order = ['week', 'month', 'quarter'], next = order[(order.indexOf(P.unit) + 1) % 3];
	P.unit = next; if (next === 'week') { P.start = D(2027, 1, 4); P.n = 16; } else if (next === 'month') { P.start = D(2027, 1, 1); P.n = 5; } else { P.start = D(2027, 1, 1); P.n = 4; }
	DEMO.toast = `Einheit ist jetzt ${UNIT_N[next]}. Alle Daten bleiben gleich.`; demoDraw();
}
function demoRename(b) {
	const cv = document.getElementById('demo-plan'), L = planLayout(DEMO.P, 'Z1', { edit: true }), bb = L.bars.find(q => q.b === b); if (!bb) return;
	const r = cv.getBoundingClientRect(), k = r.width / DEMO.spec.w, inp = document.createElement('input');
	inp.value = b.t; inp.setAttribute('aria-label', 'Name des Balkens');
	Object.assign(inp.style, { position: 'absolute', left: (window.scrollX + r.left + (DZ.ox + bb.x * DZ.z) * k) + 'px', top: (window.scrollY + r.top + (DZ.oy + bb.y * DZ.z) * k) + 'px', width: Math.max(160, bb.w * DZ.z * k) + 'px', height: (bb.h * DZ.z * k) + 'px', font: '700 14px Arial, sans-serif', border: '2px solid #00679e', borderRadius: '6px', padding: '0 8px', zIndex: 60, boxSizing: 'border-box' });
	document.body.appendChild(inp); inp.focus(); inp.select();
	const done = ok => { if (ok && inp.value.trim()) b.t = inp.value.trim(); inp.remove(); demoDraw(); cv.focus(); };
	inp.onkeydown = e => { if (e.key === 'Enter') done(true); if (e.key === 'Escape') done(false); }; inp.onblur = () => done(true);
}
/* Zeitstrahl: über der Linie fahren, klicken = Ereignis, entlang ziehen = Zeitraum */
const CZ = { z: .62, ox: 20, oy: 40 };
function chronSpec() {
	const CH = DEMO.CH, L = chronLayoutH(MC, CH), h = Math.ceil(CZ.oy + (L.H + 40) * CZ.z + 30);
	return { w: 1360, h, z: CZ.z, ox: CZ.ox, oy: CZ.oy + 40 * CZ.z, label: '', draw: c => {
		const LL = drawC1(c, CH, { sel: DEMO.csel }), hv = DEMO.chover, d = DEMO.cdrag, ly = LL.lineY;
		if (d && Math.abs(d.x1 - d.x0) > 6) { const a = Math.min(d.x0, d.x1), b = Math.max(d.x0, d.x1); rr(c, a, ly - 14, b - a, 28, 6); c.fillStyle = 'rgba(0,103,158,.14)'; c.fill(); c.setLineDash([5 / c.Z, 4 / c.Z]); c.strokeStyle = SEL; c.lineWidth = 1.5 / c.Z; c.stroke(); c.setLineDash([]); const ya = yearAt(LL, a), yb = yearAt(LL, b); plakette(c, (a + b) / 2, ly - 18, `${ya} – ${yb} · ${yb - ya} Jahre`); }
		else if (hv) { c.beginPath(); c.arc(hv.x, ly, 8, 0, 7); c.fillStyle = WHITE; c.fill(); c.strokeStyle = SEL; c.lineWidth = 2 / c.Z; c.stroke(); plusBtn(c, hv.x, ly - 40); plakette(c, hv.x, ly - 54, String(yearAt(LL, hv.x))); plakette(c, hv.x, ly + 20, 'Klicken: Ereignis · Ziehen: Zeitraum', { below: true }); }
	} };
}
const yearAt = (L, x) => Math.round(1945 + (x - 48) / L.ppy);
function chronDraw() { const cv = document.getElementById('demo-chron'); if (!cv) return; const sp = chronSpec(); paint(cv, sp); cv.style.width = '100%'; cv.style.height = 'auto'; DEMO.cspec = sp; }
function chronInit() {
	const cv = document.getElementById('demo-chron'); if (!cv) return; if (!DEMO.CH) demoReset(); chronDraw();
	const pos = e => { const r = cv.getBoundingClientRect(), k = DEMO.cspec.w / r.width; return [((e.clientX - r.left) * k - DEMO.cspec.ox) / CZ.z, ((e.clientY - r.top) * k - DEMO.cspec.oy) / CZ.z]; };
	const onLine = (x, y) => { const L = chronLayoutH(MC, DEMO.CH); return Math.abs(y - L.lineY) < 22 && x > 48 && x < L.W - 48 ? L : null; };
	cv.onpointermove = e => { const [x, y] = pos(e); if (DEMO.cdrag) { DEMO.cdrag.x1 = x; chronDraw(); return; } const L = onLine(x, y); DEMO.chover = L ? { x } : null; cv.style.cursor = L ? 'pointer' : 'default'; chronDraw(); };
	cv.onpointerleave = () => { DEMO.chover = null; chronDraw(); };
	cv.onpointerdown = e => { if (e.pointerType === 'touch') return; const [x, y] = pos(e), L = onLine(x, y); if (!L) return; cv.setPointerCapture(e.pointerId); DEMO.cdrag = { x0: x, x1: x, L }; };
	cv.onpointerup = () => {
		const d = DEMO.cdrag; DEMO.cdrag = null; if (!d) return; const L = d.L;
		if (Math.abs(d.x1 - d.x0) > 6) { const a = Math.min(d.x0, d.x1), b = Math.max(d.x0, d.x1); DEMO.CH.periods.push({ t: 'Neuer Zeitraum', a: (a - 48) / L.ppy + 1945, b: (b - 48) / L.ppy + 1945, col: 'orange', lvl: 1, label: `${yearAt(L, a)}–${yearAt(L, b)}` }); }
		else { const y = yearAt(L, d.x0), name = 'Neues Ereignis ' + y; DEMO.CH.events.push({ t: name, d: D(y, 7, 1), cat: 'gesellschaft', k: 'card', i: 'star' }); DEMO.csel = name; }
		DEMO.chover = null; chronDraw();
	};
}
function pageDemo() {
	return `<section class="sec" data-od-id="demo-plan-sec"><h3>Zeitplan (Z1)</h3><p class="lead">Über eine leere Stelle fahren und ziehen legt einen Balken an. Balken ziehen verschiebt, die Enden ändern die Dauer; die Plakette zeigt die Daten. „Woche“ links oben schaltet die Einheit, „+ Zeile“ unten fügt eine Zeile an. Tastatur: Tab wählt einen Balken, ← → verschiebt, Umschalt + ← → ändert das Ende, Enter benennt, Entf löscht.</p>
	<div class="demo"><canvas id="demo-plan" tabindex="0" aria-label="Zeitplan zum Ausprobieren"></canvas><div class="bar"><button type="button" data-demo-reset>Zurücksetzen</button><span>Finger schwenken hier nicht; Stift und Maus bearbeiten.</span></div></div></section>
	<section class="sec" data-od-id="demo-chron-sec"><h3>Zeitstrahl (C1)</h3><p class="lead">Über die Linie fahren zeigt Datum und „+“. Klicken legt ein Ereignis an, entlang der Linie ziehen einen Zeitraum (er erscheint als Klammer unter der Linie).</p>
	<div class="demo"><canvas id="demo-chron" aria-label="Zeitstrahl zum Ausprobieren"></canvas></div></section>`;
}
document.addEventListener('click', e => { if (e.target.closest('[data-demo-reset]')) { demoReset(); demoDraw(); chronDraw(); } });
Object.assign(window, { pageDemo, demoInit, chronInit, demoReset });
