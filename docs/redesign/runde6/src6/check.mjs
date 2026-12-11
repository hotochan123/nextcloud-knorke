// Prüft runde6.html ohne Browser: führt die Skripte mit einer Canvas-Nachbildung aus, öffnet jede Ansicht (#Z0 … #E)
// und rechnet jede Zeichenoperation mit Verschiebung, Zoom, Drehung und Clip nach.
// Meldet: Skriptfehler, leere Kacheln, Text außerhalb seiner Kachel (bei eingepassten Kacheln), Text über Text.
// Aufruf: node src6/check.mjs
import fs from 'fs';
import vm from 'vm';
const html = fs.readFileSync(new URL('../runde6.html', import.meta.url), 'utf8');
const scripts = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m => m[1]);
const W = (s, wt) => { let w = 0; for (const ch of s) w += /[il.,:;'|!·]/.test(ch) ? .28 : /[mwMW]/.test(ch) ? .86 : /[A-ZÄÖÜ]/.test(ch) ? .68 : /[0-9]/.test(ch) ? .56 : ch === ' ' ? .28 : .53; return w * (wt >= 600 ? 1.08 : 1); };
let LOG = null;
function mkCtx(cv) {
	let T = [1, 0, 0, 1, 0, 0]; const stack = []; let clip = null; let fontSize = 10, fontWt = 400, align = 'left', base = 'alphabetic';
	const ap = (x, y) => [T[0] * x + T[2] * y + T[4], T[1] * x + T[3] * y + T[5]];
	const mul = (a, b) => [a[0] * b[0] + a[2] * b[1], a[1] * b[0] + a[3] * b[1], a[0] * b[2] + a[2] * b[3], a[1] * b[2] + a[3] * b[3], a[0] * b[4] + a[2] * b[5] + a[4], a[1] * b[4] + a[3] * b[5] + a[5]];
	let path = [];
	const ctx = {
		canvas: cv, save() { stack.push([T.slice(), clip, fontSize, fontWt, align, base]); }, restore() { const s = stack.pop(); if (s) [T, clip, fontSize, fontWt, align, base] = s; },
		setTransform(a, b, c, d, e, f) { T = [a, b, c, d, e, f]; }, translate(x, y) { T = mul(T, [1, 0, 0, 1, x, y]); }, scale(x, y) { T = mul(T, [x, 0, 0, y, 0, 0]); }, rotate(r) { T = mul(T, [Math.cos(r), Math.sin(r), -Math.sin(r), Math.cos(r), 0, 0]); },
		beginPath() { path = []; }, rect(x, y, w, h) { path.push(ap(x, y), ap(x + w, y + h)); }, roundRect(x, y, w, h) { this.rect(x, y, w, h); },
		clip() { if (!path.length) return; const xs = path.map(p => p[0]), ys = path.map(p => p[1]); const r = [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)]; clip = clip ? [Math.max(clip[0], r[0]), Math.max(clip[1], r[1]), Math.min(clip[2], r[2]), Math.min(clip[3], r[3])] : r; },
		fillText(t, x, y) {
			if (!LOG) return; const dpr = cv._dpr || 1, sc = Math.hypot(T[0], T[1]) / dpr, w = W(String(t), fontWt) * fontSize, rot = Math.abs(T[1]) > 1e-6;
			const ox = align === 'center' ? -w / 2 : align === 'right' ? -w : 0, oy = base === 'middle' ? -fontSize * .5 : base === 'top' ? 0 : -fontSize * .8;
			const p0 = ap(x + ox, y + oy), p1 = ap(x + ox + w, y + oy + fontSize);
			let r = [Math.min(p0[0], p1[0]) / dpr, Math.min(p0[1], p1[1]) / dpr, Math.max(p0[0], p1[0]) / dpr, Math.max(p0[1], p1[1]) / dpr];
			if (clip) { const c = clip.map(v => v / dpr); if (r[2] < c[0] || r[0] > c[2] || r[3] < c[1] || r[1] > c[3]) return; r = [Math.max(r[0], c[0]), Math.max(r[1], c[1]), Math.min(r[2], c[2]), Math.min(r[3], c[3])]; }
			LOG.texts.push({ t: String(t), r, px: fontSize * sc, rot, alpha: 1 });
		},
		measureText(t) { return { width: W(String(t), fontWt) * fontSize }; },
		fill() { if (LOG) LOG.ops++; }, stroke() { if (LOG) LOG.ops++; }, fillRect() { if (LOG) LOG.ops++; }, strokeRect() { if (LOG) LOG.ops++; }, drawImage() { if (LOG) LOG.imgs++; },
		setLineDash() { }, moveTo(x, y) { path.push(ap(x, y)); }, lineTo(x, y) { path.push(ap(x, y)); }, arc(x, y, r) { path.push(ap(x - r, y - r), ap(x + r, y + r)); }, arcTo(a, b) { path.push(ap(a, b)); }, ellipse(x, y) { path.push(ap(x, y)); }, closePath() { }, quadraticCurveTo(a, b, x, y) { path.push(ap(x, y)); }, bezierCurveTo(a, b, c, d, x, y) { path.push(ap(x, y)); },
	};
	Object.defineProperty(ctx, 'font', { set(v) { const m = String(v).match(/(\d+)\s+([\d.]+)px/); if (m) { fontWt = +m[1]; fontSize = +m[2]; } }, get() { return `${fontWt} ${fontSize}px Arial`; } });
	Object.defineProperty(ctx, 'textAlign', { set(v) { align = v; }, get() { return align; } });
	Object.defineProperty(ctx, 'textBaseline', { set(v) { base = v; }, get() { return base; } });
	return ctx;
}
function mkCanvas() { const cv = { width: 0, height: 0, style: {}, dataset: {}, getContext() { return this._c || (this._c = mkCtx(this)); }, getBoundingClientRect() { return { left: 0, top: 0, width: 1360, height: 700 }; } }; Object.defineProperty(cv, 'width', { set(v) { this._w = v; }, get() { return this._w; } }); return cv; }
const els = {};
const doc = {
	createElement: t => t === 'canvas' ? mkCanvas() : { style: {}, setAttribute() { }, focus() { }, select() { }, remove() { } },
	getElementById: id => els[id] || (els[id] = id.startsWith('demo') ? Object.assign(mkCanvas(), { focus() { } }) : { id, innerHTML: '', querySelectorAll: sel => { if (!/canvas/.test(sel)) return []; return [...els[id].innerHTML.matchAll(/data-t="(\d+)"/g)].map(m => { const c = mkCanvas(); c.dataset.t = m[1]; return c; }); } }),
	addEventListener() { }, querySelectorAll: () => [], body: { appendChild() { } },
};
const ctx = { document: doc, window: null, location: { hash: '' }, history: { replaceState(a, b, h) { ctx.location.hash = h; } }, localStorage: { getItem: () => null, setItem() { } }, scrollTo() { }, devicePixelRatio: 1, addEventListener() { }, Image: class { constructor() { this.complete = true; this.naturalWidth = 800; } addEventListener() { } }, Path2D: class { constructor(d) { this.d = d; } }, console, Math, JSON, Date, Object, Array, String, Number };
ctx.window = ctx; vm.createContext(ctx);
/* Seiten prüfen: paint() wird abgefangen, um je Kachel Text zu sammeln */
let err = 0;
scripts.forEach((s, i) => { try { vm.runInContext(s, ctx, { filename: 'script' + i }); } catch (e) { console.log('FEHLER beim Laden, Skript', i, e.message, e.stack.split('\n')[1]); err++; } });
const origPaint = ctx.paint;
const routes = ['Z', 'Z0', 'Z1', 'Z2', 'Z3', 'C', 'C0', 'C1', 'C2', 'C3', 'I', 'I1', 'I2', 'I3', 'A', 'A0', 'A2', 'A3', 'A4', 'A5', 'A6', 'A7', 'A8', 'E'];
let tilesTotal = 0, issues = 0;
for (const r of routes) {
	ctx.location.hash = '#' + r;
	const found = [];
	ctx.paint = (cv, spec) => { LOG = { texts: [], ops: 0, imgs: 0 }; cv._dpr = 1; try { origPaint(cv, spec); } catch (e) { console.log(`FEHLER #${r} Kachel`, e.stack.split('\n').slice(0, 3).join(' | ')); err++; } found.push({ spec, log: LOG }); LOG = null; };
	try { vm.runInContext('ST = parseHash(); render();', ctx); } catch (e) { console.log(`FEHLER #${r}`, e.stack.split('\n').slice(0, 4).join(' | ')); err++; continue; }
	const main = els.main.innerHTML;
	if (!new RegExp(`aria-label="Variante ${r}"`).test(main)) { console.log(`#${r}: großes Kürzel fehlt`); issues++; }
	if (/\{\{|undefined|NaN/.test(main)) { console.log(`#${r}: Platzhalter/undefined im HTML`); issues++; }
	for (const [k, f] of found.entries()) {
		tilesTotal++;
		const { spec, log } = f, cropT = spec.label && /Zoom \d+ %/.test(spec.label) && spec.ox < 0;
		if (log.ops < 5) { console.log(`#${r} Kachel ${k}: fast leer (${log.ops} Ops)`); issues++; }
		for (const t of log.texts) {
			if (/NaN|undefined/.test(t.t)) { console.log(`#${r} Kachel ${k}: Text „${t.t}“`); issues++; }
			if (!cropT && (t.r[0] < -1 || t.r[2] > spec.w + 1 || t.r[1] < -1 || t.r[3] > spec.h + 1)) { console.log(`#${r} Kachel ${k} (${spec.w}×${spec.h}): Text ragt hinaus „${t.t}“ [${t.r.map(Math.round)}]`); issues++; }
		}
		/* Text über Text (beide lesbar groß, nicht gedreht) */
		const T = log.texts.filter(t => !t.rot && t.px >= 7 && t.r[2] - t.r[0] > 2);
		for (let i = 0; i < T.length; i++) for (let j = i + 1; j < T.length; j++) { const a = T[i].r, b = T[j].r, ox = Math.min(a[2], b[2]) - Math.max(a[0], b[0]), oy = Math.min(a[3], b[3]) - Math.max(a[1], b[1]); if (ox > 3 && oy > 3 && !(T[i].t === T[j].t && ox > 10)) { if (process.argv.includes('-v') || ox * oy > 30) { console.log(`#${r} Kachel ${k}: Überdeckung „${T[i].t}“ × „${T[j].t}“ (${Math.round(ox)}×${Math.round(oy)})`); issues++; } } }
	}
}
console.log(`\n${routes.length} Ansichten, ${tilesTotal} Kacheln, ${err} Fehler, ${issues} Hinweise`);
