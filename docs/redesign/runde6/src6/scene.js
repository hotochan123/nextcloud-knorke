/* Runde 6 · Leinwand-Bausteine (Kopie aus Runde 4, src4/scene.js). Auswahl nach UEBERGABE-6 §2.1: Umriss 2 px, 4 px außen, runde Griffe 12 px.
   Nur Konva-Mittel: Rechtecke mit Radius, Pfade, Kreise, Linien mit Strichmuster, Text (Arial), Deckkraft, Schatten, Clip. */
const PAL = {
	hellblau: ['#a2d9fe', '#0275a9'], tuerkis: ['#8fe7e1', '#087c77'], salbei: ['#b3e8b3', '#307d37'], gelb: ['#faea89', '#7e6f01'],
	orange: ['#febf87', '#a25d04'], koralle: ['#ffaaa7', '#c43e45'], rosa: ['#f9b7d6', '#b94082'], lila: ['#d9b9ee', '#9550bb'],
	indigo: ['#b9c8fc', '#5165d3'], sand: ['#e1ceb0', '#816b46'], weiss: ['#ffffff', '#6f6f6d'], grau: ['#e0e0dd', '#6f6f6d'], schwarz: ['#191b1d', '#191b1d'],
};
const BG = '#f3f2f0', INK = '#191b1d', SEL = '#00679e', FRAME_LINE = '#8a8c8e';
const FONT = 'Arial, "Liberation Sans", Helvetica, sans-serif';
const rgba = (hex, a) => { const n = parseInt(hex.slice(1), 16); return `rgba(${n >> 16},${(n >> 8) & 255},${n & 255},${a})`; };

/* ── Zeichenfläche: z = Zoom, alles in Leinwand-Einheiten ── */
function withShadow(c, sh, fn) {
	/* Konva: Schatten wird mit dem Zoom skaliert und fällt in Bildschirm-Richtung */
	c.save(); c.shadowColor = `rgba(0,0,0,${sh.a})`; c.shadowBlur = sh.blur * c.Z * c.DPR; c.shadowOffsetX = (sh.x || 0) * c.Z * c.DPR; c.shadowOffsetY = sh.y * c.Z * c.DPR; fn(); c.restore();
}
function rr(c, x, y, w, h, r) { c.beginPath(); c.roundRect ? c.roundRect(x, y, w, h, r) : (c.moveTo(x + r, y), c.arcTo(x + w, y, x + w, y + h, r), c.arcTo(x + w, y + h, x, y + h, r), c.arcTo(x, y + h, x, y, r), c.arcTo(x, y, x + w, y, r), c.closePath()); }
/* Vieleck mit gerundeten Ecken (arcTo) */
function poly(c, pts, r = 0) {
	c.beginPath();
	if (!r) { pts.forEach((p, i) => i ? c.lineTo(p[0], p[1]) : c.moveTo(p[0], p[1])); c.closePath(); return; }
	const n = pts.length, mid = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
	const s = mid(pts[n - 1], pts[0]); c.moveTo(s[0], s[1]);
	for (let i = 0; i < n; i++) { const p = pts[i], q = pts[(i + 1) % n]; c.arcTo(p[0], p[1], q[0], q[1], r); }
	c.closePath();
}
/* ── Text wie Knorke: umbrechen, verkleinern, ab ≤16 lange Wörter trennen ── */
function font(c, s, wt = 400) { c.font = `${wt} ${s}px ${FONT}`; }
function wrapLines(c, text, maxW, s, wt, hyph) {
	font(c, s, wt); const words = text.split(/\s+/), out = []; let cur = '';
	const push = w => { const t = cur ? cur + ' ' + w : w; if (c.measureText(t).width <= maxW) cur = t; else { if (cur) out.push(cur); cur = w; } };
	for (const w of words) {
		if (c.measureText(w).width > maxW) {
			if (!hyph) return null;
			let rest = w; if (cur) { out.push(cur); cur = ''; }
			while (c.measureText(rest).width > maxW) { let k = rest.length - 1; while (k > 1 && c.measureText(rest.slice(0, k) + '-').width > maxW) k--; out.push(rest.slice(0, k) + '-'); rest = rest.slice(k); }
			cur = rest; continue;
		}
		push(w);
	}
	if (cur) out.push(cur); return out;
}
function fitText(c, text, maxW, maxH, start, lh, wt = 400, min = 10) {
	for (let s = start; s >= min; s--) { const L = wrapLines(c, text, maxW, s, wt, s <= 16); if (L && L.length * s * lh <= maxH) return { s, L }; }
	return { s: min, L: wrapLines(c, text, maxW, min, wt, true) };
}
function drawText(c, text, box, o = {}) {
	const lh = o.lh || 1.2, wt = o.wt || 400, al = o.align || 'center', va = o.valign || 'middle';
	let { s, L } = o.fixed ? { s: o.size, L: null } : fitText(c, text, box.w, box.h, o.size || 22, lh, wt, o.min || 10);
	if (o.fixed) { /* feste Schriftgröße: was nicht passt, endet mit … */ L = wrapLines(c, text, box.w, s, wt, true); const max = Math.max(1, Math.floor(box.h / (s * lh) + 1e-6)); if (L.length > max) { L = L.slice(0, max); let l = L[max - 1].replace(/-$/, ''); while (l.length > 1 && c.measureText(l + '…').width > box.w) l = l.slice(0, -1); L[max - 1] = l + '…'; } }
	font(c, s, wt); c.fillStyle = o.color || INK; c.textBaseline = 'middle'; c.textAlign = al === 'left' ? 'left' : al === 'right' ? 'right' : 'center';
	const tx = al === 'left' ? box.x : al === 'right' ? box.x + box.w : box.x + box.w / 2, th = L.length * s * lh;
	const y0 = va === 'top' ? box.y : va === 'bottom' ? box.y + box.h - th : box.y + (box.h - th) / 2;
	L.forEach((l, i) => c.fillText(l, tx, y0 + (i + .5) * s * lh));
	return s;
}
/* ── Auswahl, Tags, Abstimmung, Reaktion (nicht Thema, muss Platz haben) ── */
function selection(c, x, y, w, h, o2 = {}) {
	/* Umriss 2 px in der Hauptfarbe, 4 px außerhalb; runde weiße Griffe 12 px (Stift/Finger 16) */
	const z = c.Z, o = 4 / z, hs = (o2.touch ? 16 : 12) / z; c.save(); c.strokeStyle = SEL; c.lineWidth = 2 / z; rr(c, x - o, y - o, w + 2 * o, h + 2 * o, (o2.r || 0) + o); c.stroke();
	const pts = o2.handles || [[x - o, y - o], [x + w + o, y - o], [x - o, y + h + o], [x + w + o, y + h + o]];
	for (const [a, b] of pts) { c.beginPath(); c.arc(a, b, hs / 2, 0, 7); c.fillStyle = '#fff'; c.fill(); c.lineWidth = 2 / z; c.stroke(); }
	c.restore();
}
function tags(c, x, y, w, list) {
	let tx = x; font(c, 13, 400);
	for (const [t, col] of list) { const tw = c.measureText(t).width + 14; rr(c, tx, y, tw, 22, 11); c.fillStyle = PAL[col][1]; c.fill(); c.fillStyle = '#fff'; c.textAlign = 'left'; c.textBaseline = 'middle'; c.fillText(t, tx + 7, y + 11.5); tx += tw + 6; }
}
function voteDot(c, cx, cy, n) { const z = c.Z, r = 14 / z; c.save(); c.beginPath(); c.arc(cx, cy, r, 0, 7); c.fillStyle = SEL; c.fill(); c.strokeStyle = '#fff'; c.lineWidth = 2 / z; c.stroke(); font(c, 13 / z, 700); c.fillStyle = '#fff'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(String(n), cx, cy + .5 / z); c.restore(); }
function reactions(c, x, y) { rr(c, x, y, 76, 28, 14); c.fillStyle = '#fff'; c.fill(); c.strokeStyle = '#e0e0dd'; c.lineWidth = 1; c.stroke(); font(c, 15); c.fillStyle = INK; c.textAlign = 'left'; c.textBaseline = 'middle'; c.fillText('👍 3', x + 10, y + 14.5); c.fillText('🎉', x + 50, y + 14.5); }

/* ── Notizen ── */
function note(c, n, NS) {
	const S = n.size || NS.size || 200, x = n.x, y = n.y, col = PAL[n.color || 'hellblau'], r = NS.radius;
	c.save();
	if (n.rot) { c.translate(x + S / 2, y + S / 2); c.rotate(n.rot * Math.PI / 180); c.translate(-x - S / 2, -y - S / 2); }
	const shapePath = () => { if (NS.ear) { const e = NS.ear; c.beginPath(); c.moveTo(x + r, y); c.arcTo(x + S, y, x + S, y + S, r); c.lineTo(x + S, y + S - e); c.lineTo(x + S - e, y + S); c.arcTo(x, y + S, x, y, r); c.arcTo(x, y, x + S, y, r); c.closePath(); } else rr(c, x, y, S, S, r); };
	const shadows = c.Z >= .3 ? NS.shadow : [];
	/* abstehende Ecken: zwei kleine, schräge Flächen unter der Notiz – nur ihr Schatten ist zu sehen */
	if (NS.lift && c.Z >= .3) for (const side of [-1, 1]) withShadow(c, NS.lift, () => { c.save(); const cx = side < 0 ? x + 30 : x + S - 30; c.translate(cx, y + S - 14); c.rotate(side * 4 * Math.PI / 180); c.fillStyle = col[0]; c.fillRect(-26, -10, 52, 20); c.restore(); });
	if (!shadows.length) { shapePath(); c.fillStyle = col[0]; c.fill(); }
	for (const sh of shadows) withShadow(c, sh, () => { shapePath(); c.fillStyle = col[0]; c.fill(); });
	if (NS.edge) { shapePath(); c.strokeStyle = rgba(n.color === 'weiss' ? PAL.grau[1] : col[1], NS.edge.a); c.lineWidth = NS.edge.w; c.stroke(); }
	if (NS.highlight) { c.save(); shapePath(); c.clip(); c.fillStyle = 'rgba(255,255,255,.45)'; c.fillRect(x, y, S, 1.5); c.restore(); }
	if (NS.ear) { const e = NS.ear; c.beginPath(); c.moveTo(x + S, y + S - e); c.lineTo(x + S - e, y + S - e + 2); c.lineTo(x + S - e, y + S); c.closePath(); withShadow(c, { y: 1, blur: 2, a: .12 }, () => { c.fillStyle = col[0]; c.fill(); }); c.fillStyle = rgba(n.color === 'weiss' ? PAL.grau[1] : col[1], .22); c.fill(); }
	if (NS.tape) { c.save(); c.translate(x + S / 2, y + 2); c.rotate(-2.5 * Math.PI / 180); c.fillStyle = rgba(n.color === 'weiss' ? PAL.grau[1] : col[1], .22); c.fillRect(-36, -11, 72, 22); c.restore(); }
	const T = NS.text, pad = T.pad, tagH = n.tags ? 30 : 0;
	if (n.text) drawText(c, n.text, { x: x + pad, y: y + pad, w: S - 2 * pad, h: S - 2 * pad - tagH }, { size: n.fs || 22, lh: T.lh, wt: T.wt, align: n.align || T.align, valign: n.valign || T.valign, color: n.color === 'schwarz' ? '#ffffff' : INK });
	if (n.tags) tags(c, x + 10, y + S - 30, S, n.tags);
	c.restore();
	if (n.vote) voteDot(c, x + S - 2, y + 2, n.vote);
	if (n.react) reactions(c, x, y + S + 8);
	if (n.sel) selection(c, x, y, S, S);
}

/* ── Grundformen und Flussdiagramm ── */
function shapePath(c, k, x, y, w, h, FS) {
	const pr = FS.polyR || 0;
	switch (k) {
		case 'rect': return FS.rectR ? rr(c, x, y, w, h, FS.rectR) : (c.beginPath(), c.rect(x, y, w, h));
		case 'round': return rr(c, x, y, w, h, FS.roundR === 'pct' ? Math.min(w, h) * .15 : FS.roundR);
		case 'ellipse': c.beginPath(); c.ellipse(x + w / 2, y + h / 2, w / 2, h / 2, 0, 0, 7); return;
		case 'diamond': return poly(c, [[x + w / 2, y], [x + w, y + h / 2], [x + w / 2, y + h], [x, y + h / 2]], pr);
		case 'triangle': return poly(c, [[x + w / 2, y], [x + w, y + h], [x, y + h]], pr);
		case 'arrow': return poly(c, [[x, y + h * .25], [x + w * .65, y + h * .25], [x + w * .65, y], [x + w, y + h / 2], [x + w * .65, y + h], [x + w * .65, y + h * .75], [x, y + h * .75]], pr);
		case 'doc': { const r = FS.rectR || 0; c.beginPath(); c.moveTo(x, y + h * .85); c.lineTo(x, y + r); c.arcTo(x, y, x + w, y, r); c.arcTo(x + w, y, x + w, y + h, r); c.lineTo(x + w, y + h * .85); c.bezierCurveTo(x + w * .75, y + h * .65, x + w * .5, y + h * 1.05, x + w * .25, y + h * .95); c.quadraticCurveTo(x + w * .1, y + h * .9, x, y + h * .85); c.closePath(); return; }
		case 'db': { const e = h * .12; c.beginPath(); c.moveTo(x, y + e); c.ellipse(x + w / 2, y + e, w / 2, e, 0, Math.PI, 0); c.lineTo(x + w, y + h - e); c.ellipse(x + w / 2, y + h - e, w / 2, e, 0, 0, Math.PI); c.closePath(); return; }
	}
}
/* Textfeld je Form (Anteil der Fläche) */
function textBox(k, x, y, w, h, FS) {
	const better = FS.field === 'better';
	/* neu: Raute 58 × 38 %, Dreieck unten ab 60 % der Höhe, 58 % breit, Innenabstand 4 (die Ecken des Felds liegen schon innen an der Kontur); Ellipse 84 × 54 %, Innenabstand 8 */
	const B = better ? { ellipse: [.84, .54], diamond: [.58, .38], tri: [.58, .4, .6] } : { ellipse: [.71, .71], diamond: [.5, .5], tri: [.5, .5, .5] };
	const p = better ? ({ diamond: 4, triangle: 4, ellipse: 8 }[k] ?? FS.pad) : FS.pad;
	let b;
	if (k === 'ellipse' || k === 'diamond') { const [fw, fh] = B[k]; b = { x: x + w * (1 - fw) / 2, y: y + h * (1 - fh) / 2, w: w * fw, h: h * fh }; }
	else if (k === 'triangle') { const [fw, , t] = B.tri; b = { x: x + w * (1 - fw) / 2, y: y + h * t, w: w * fw, h: h * (1 - t) }; }
	else if (k === 'arrow') b = { x, y: y + h * .25, w: w * .65, h: h * .5 };
	else if (k === 'db') b = { x, y: y + h * .24, w, h: h * .7 };
	else if (k === 'doc') b = { x, y, w, h: h * .8 };
	else b = { x, y, w, h };
	return { x: b.x + p, y: b.y + p, w: Math.max(4, b.w - 2 * p), h: Math.max(4, b.h - 2 * p) };
}
function shape(c, s, FS) {
	const hue = s.color || FS.fill || "weiss", fill = PAL[hue][0], w = s.sw ?? FS.sw;
	const strokeCol = s.stroke || (FS.tone && hue !== "weiss" ? PAL[hue][1] : FS.ink);
	const P = () => shapePath(c, s.k, s.x, s.y, s.w, s.h, FS);
	c.save(); c.globalAlpha = 1;
	if (FS.shadow && c.Z >= .3 && (s.alpha ?? 1) > 0) withShadow(c, FS.shadow, () => { P(); c.fillStyle = (s.alpha ?? 1) < 1 ? rgba(fill, .001) : fill; c.fill(); });
	P(); c.fillStyle = (s.alpha ?? 1) < 1 ? rgba(fill, s.alpha) : fill; c.fill();
	if (w > 0) { P(); c.strokeStyle = strokeCol; c.lineWidth = w; c.lineJoin = FS.polyR || FS.rectR ? 'round' : 'miter'; if (s.dash === 'dash') c.setLineDash([4 * w, 3 * w]); if (s.dash === 'dot') { c.setLineDash([0.01, 2.5 * w]); c.lineCap = 'round'; } c.stroke(); c.setLineDash([]); c.lineCap = 'butt'; }
	if (s.db) { c.beginPath(); const e = s.h * .12; c.ellipse(s.x + s.w / 2, s.y + e, s.w / 2, e, 0, 0, Math.PI); c.strokeStyle = strokeCol; c.lineWidth = w; c.stroke(); }
	if (s.showField) { const b = textBox(s.k, s.x, s.y, s.w, s.h, FS); c.setLineDash([4 / c.Z, 3 / c.Z]); c.strokeStyle = SEL; c.lineWidth = 1 / c.Z; c.strokeRect(b.x, b.y, b.w, b.h); c.setLineDash([]); }
	if (s.text) drawText(c, s.text, textBox(s.k, s.x, s.y, s.w, s.h, FS), { size: s.fs || FS.fs, lh: FS.lh, color: INK, min: 8, fixed: s.fixed });
	c.restore();
	if (s.sel) selection(c, s.x, s.y, s.w, s.h);
}
/* Andockpunkt einer Form: Mitte der Seite */
function anchor(s, side) {
	const m = { r: [s.x + s.w, s.y + s.h / 2, 1, 0], l: [s.x, s.y + s.h / 2, -1, 0], t: [s.x + s.w / 2, s.y, 0, -1], b: [s.x + s.w / 2, s.y + s.h, 0, 1] }[side];
	return { x: m[0], y: m[1], dx: m[2], dy: m[3] };
}

/* ── Verbinder ── */
function elbowPts(a, b, out = 20) {
	const A = [a.x + a.dx * out, a.y + a.dy * out], Bp = [b.x + b.dx * out, b.y + b.dy * out], pts = [[a.x, a.y], A];
	const ah = a.dx !== 0, bh = b.dx !== 0;
	if (ah && bh) { const mx = (A[0] + Bp[0]) / 2; pts.push([mx, A[1]], [mx, Bp[1]]); }
	else if (!ah && !bh) { const my = (A[1] + Bp[1]) / 2; pts.push([A[0], my], [Bp[0], my]); }
	else if (ah) pts.push([Bp[0], A[1]]); else pts.push([A[0], Bp[1]]);
	pts.push(Bp, [b.x, b.y]);
	return clean(pts);
}
function clean(p) { const o = [p[0]]; for (let i = 1; i < p.length; i++) { const q = o[o.length - 1]; if (Math.abs(q[0] - p[i][0]) < .01 && Math.abs(q[1] - p[i][1]) < .01) continue; o.push(p[i]); } for (let i = o.length - 2; i > 0; i--) { const a = o[i - 1], b = o[i], d = o[i + 1]; if ((Math.abs(a[0] - b[0]) < .01 && Math.abs(b[0] - d[0]) < .01) || (Math.abs(a[1] - b[1]) < .01 && Math.abs(b[1] - d[1]) < .01)) o.splice(i, 1); } return o; }
/* Pfeilspitze: Länge L und halbe Breite B je nach Variante */
function tipSize(w, VS) { if (VS.tip === 'fine') { const L = 6 + 4 * Math.sqrt(w); return [L, L * .36]; } const L = 3 * w + 4; return [L, L / 2]; }
const CUT = { arrow: 0, none: 0, triangle: 1, triangleOpen: 1, diamond: 1, dot: .9, circleOpen: .875 }; /* Anteil von L bis zum hinteren Rand des Endes (Raute: ×2) */
function drawEnd(c, type, tip, dir, w, VS, color) {
	if (type === 'none') return;
	const [L, B] = tipSize(w, VS), ux = dir[0], uy = dir[1], px = -uy, py = ux, X = tip[0], Y = tip[1];
	c.save(); c.fillStyle = color; c.strokeStyle = color; c.setLineDash([]); c.lineJoin = VS.tip === 'fine' ? 'miter' : 'miter'; c.lineCap = 'round';
	const bx = X - ux * L, by = Y - uy * L;
	if (type === 'arrow') { c.beginPath(); c.moveTo(bx + px * B, by + py * B); c.lineTo(X, Y); c.lineTo(bx - px * B, by - py * B); c.lineWidth = w; c.stroke(); }
	else if (type === 'triangle' || type === 'triangleOpen') { c.beginPath(); c.moveTo(X, Y); c.lineTo(bx + px * B, by + py * B); c.lineTo(bx - px * B, by - py * B); c.closePath(); if (type === 'triangle') c.fill(); else { c.fillStyle = BG; c.fill(); c.lineWidth = Math.max(1, w * .75); c.stroke(); } }
	else if (type === 'diamond') { const mx = X - ux * L, my = Y - uy * L, ex = X - ux * 2 * L, ey = Y - uy * 2 * L; c.beginPath(); c.moveTo(X, Y); c.lineTo(mx + px * B, my + py * B); c.lineTo(ex, ey); c.lineTo(mx - px * B, my - py * B); c.closePath(); c.fill(); }
	else { const r = L / 2; c.beginPath(); c.arc(X - ux * r, Y - uy * r, r * (type === 'dot' ? .8 : .75), 0, 7); if (type === 'dot') c.fill(); else { c.fillStyle = BG; c.fill(); c.lineWidth = Math.max(1, w * .75); c.stroke(); } }
	c.restore();
	return CUT[type] * L * (type === 'diamond' ? 1 : 1);
}
function connector(c, k, VS) {
	const w = k.w || 2, color = k.color || '#3d4044', end = k.end || VS.defEnd, start = k.start || 'none';
	let a = { ...k.a }, b = { ...k.b };
	const g = VS.gap || 0; a.x += a.dx * g; a.y += a.dy * g; b.x += b.dx * (VS.tipGap ?? g); b.y += b.dy * (VS.tipGap ?? g);
	const route = k.route || 'elbow';
	c.save(); c.strokeStyle = color; c.lineWidth = w; c.lineJoin = 'miter'; c.lineCap = 'butt';
	if (k.dash === 'dash') c.setLineDash([4 * w, 3 * w]); if (k.dash === 'dot') { c.setLineDash([0.01, 2.5 * w]); c.lineCap = 'round'; }
	let pts, mid, dirEnd, dirStart;
	const [L] = tipSize(w, VS), cut = (CUT[end] || 0) * L * (end === 'diamond' ? 2 : 1), cutS = (CUT[start] || 0) * L * (start === 'diamond' ? 2 : 1);
	if (route === 'curve') {
		const d = Math.hypot(b.x - a.x, b.y - a.y), kk = VS.curve === 'tense' ? Math.max(60, .6 * d) : Math.max(40, .4 * d);
		let c1 = [a.x + a.dx * kk, a.y + a.dy * kk], c2 = [b.x + b.dx * kk, b.y + b.dy * kk];
		if (VS.curve === 's') { const mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2; c1 = a.dx ? [mx, a.y] : [a.x, my]; c2 = b.dx ? [mx, b.y] : [b.x, my]; }
		const P = t => { const u = 1 - t; return [u * u * u * a.x + 3 * u * u * t * c1[0] + 3 * u * t * t * c2[0] + t * t * t * b.x, u * u * u * a.y + 3 * u * u * t * c1[1] + 3 * u * t * t * c2[1] + t * t * t * b.y]; };
		pts = []; for (let i = 0; i <= 40; i++) pts.push(P(i / 40));
		const pe = pts[pts.length - 1], pq = P(.97), dl = Math.hypot(pe[0] - pq[0], pe[1] - pq[1]); dirEnd = [(pe[0] - pq[0]) / dl, (pe[1] - pq[1]) / dl];
		c.beginPath(); c.moveTo(a.x, a.y); c.bezierCurveTo(c1[0], c1[1], c2[0], c2[1], b.x - dirEnd[0] * cut, b.y - dirEnd[1] * cut); c.stroke();
		mid = P(.5);
	} else {
		pts = route === 'straight' ? [[a.x, a.y], [b.x, b.y]] : (k.pts || elbowPts(a, b));
		if (k.pts && (VS.gap || VS.tipGap)) { pts = pts.map(p => p.slice()); pts[0] = [a.x, a.y]; pts[pts.length - 1] = [b.x, b.y]; }
		const n = pts.length, e = pts[n - 1], f = pts[n - 2], dl = Math.hypot(e[0] - f[0], e[1] - f[1]); dirEnd = [(e[0] - f[0]) / dl, (e[1] - f[1]) / dl];
		const s0 = pts[0], s1 = pts[1], sl = Math.hypot(s1[0] - s0[0], s1[1] - s0[1]); dirStart = [(s0[0] - s1[0]) / sl, (s0[1] - s1[1]) / sl];
		const draw = pts.map(p => p.slice()); draw[n - 1] = [e[0] - dirEnd[0] * cut, e[1] - dirEnd[1] * cut]; draw[0] = [s0[0] - dirStart[0] * cutS, s0[1] - dirStart[1] * cutS];
		c.beginPath(); c.moveTo(draw[0][0], draw[0][1]);
		for (let i = 1; i < n - 1; i++) {
			if (VS.corner && route === 'elbow') { const p = draw[i], q = draw[i + 1], o = draw[i - 1], r = Math.min(VS.corner, Math.hypot(p[0] - o[0], p[1] - o[1]) / 2, Math.hypot(q[0] - p[0], q[1] - p[1]) / 2); c.arcTo(p[0], p[1], q[0], q[1], r); }
			else c.lineTo(draw[i][0], draw[i][1]);
		}
		c.lineTo(draw[n - 1][0], draw[n - 1][1]); c.stroke();
		/* halbe Länge */
		let tot = 0; const seg = []; for (let i = 1; i < n; i++) { const l = Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]); seg.push(l); tot += l; }
		let h = tot / 2; mid = pts[0]; for (let i = 0; i < seg.length; i++) { if (h <= seg[i]) { const t = h / seg[i]; mid = [pts[i][0] + (pts[i + 1][0] - pts[i][0]) * t, pts[i][1] + (pts[i + 1][1] - pts[i][1]) * t, Math.abs(pts[i + 1][0] - pts[i][0]) > Math.abs(pts[i + 1][1] - pts[i][1])]; break; } h -= seg[i]; }
	}
	c.setLineDash([]);
	if (k.sel) { c.save(); c.globalAlpha = .28; c.strokeStyle = SEL; c.lineWidth = w + 8 / c.Z; c.lineCap = 'round'; c.lineJoin = 'round'; c.beginPath(); pts.forEach((p, i) => i ? c.lineTo(p[0], p[1]) : c.moveTo(p[0], p[1])); c.stroke(); c.restore(); }
	drawEnd(c, end, [b.x, b.y], dirEnd, w, VS, color);
	if (start !== 'none' && dirStart) drawEnd(c, start, [a.x, a.y], [-dirStart[0], -dirStart[1]], w, VS, color);
	c.restore();
	if (k.sel) for (const p of [[k.a.x, k.a.y], [k.b.x, k.b.y]]) { c.beginPath(); c.arc(p[0], p[1], 6 / c.Z, 0, 7); c.fillStyle = '#fff'; c.fill(); c.strokeStyle = SEL; c.lineWidth = 2 / c.Z; c.stroke(); }
	if (k.label && c.Z >= .3) label(c, k.label, mid, VS, k.under);
}
function label(c, t, mid, VS, under) {
	const L = VS.label || {}, size = L.size || 16, pad = L.pad ?? 4;
	const lines = wrapLines(c, t, 240 - 2 * pad, size, 400, true), lw = Math.max(...lines.map(l => (font(c, size), c.measureText(l).width))), lh = size * 1.2;
	const bw = lw + 2 * pad + (L.kind === 'pill' ? 8 : 0), bh = lines.length * lh + 2 * pad;
	let cx = mid[0], cy = mid[1];
	if (L.kind === 'above') cy -= (mid[2] === false ? 0 : bh / 2 + 3), cx += (mid[2] === false ? bw / 2 + 6 : 0);
	c.save();
	if (L.kind === 'pill') { rr(c, cx - bw / 2, cy - bh / 2, bw, bh, Math.min(bh / 2, 12)); c.fillStyle = '#ffffff'; c.fill(); c.strokeStyle = 'rgba(25,27,29,.28)'; c.lineWidth = 1; c.stroke(); }
	else if (L.kind !== 'above') { rr(c, cx - bw / 2, cy - bh / 2, bw, bh, 3); c.fillStyle = BG; c.fill(); }
	font(c, size); c.fillStyle = INK; c.textAlign = 'center'; c.textBaseline = 'middle';
	lines.forEach((l, i) => c.fillText(l, cx, cy - bh / 2 + pad + (i + .5) * lh));
	c.restore();
	void under;
}
/* Frame mit Reiter A2 (Runde 2) */
function frameA2(c, f) {
	const { x, y, w, h } = f, col = PAL[f.color || 'weiss'], mid = { weiss: '#d1d1ce', gelb: '#e8ce49', hellblau: '#6bbef2' }[f.color || 'weiss'], r = 6, TH = 40;
	font(c, 22, 600); const tw = c.measureText(f.title).width + 28;
	const P = () => { c.beginPath(); c.moveTo(x, y + h - r); c.lineTo(x, y - TH + r); c.arcTo(x, y - TH, x + r, y - TH, r); c.lineTo(x + tw - r, y - TH); c.arcTo(x + tw, y - TH, x + tw, y - TH + r, r); c.lineTo(x + tw, y); c.lineTo(x + w - r, y); c.arcTo(x + w, y, x + w, y + r, r); c.lineTo(x + w, y + h - r); c.arcTo(x + w, y + h, x + w - r, y + h, r); c.lineTo(x + r, y + h); c.arcTo(x, y + h, x, y + h - r, r); c.closePath(); };
	P(); c.fillStyle = col[0]; c.fill();
	c.beginPath(); c.moveTo(x, y); c.lineTo(x, y - TH + r); c.arcTo(x, y - TH, x + r, y - TH, r); c.lineTo(x + tw - r, y - TH); c.arcTo(x + tw, y - TH, x + tw, y - TH + r, r); c.lineTo(x + tw, y); c.closePath(); c.fillStyle = mid; c.fill();
	P(); c.strokeStyle = FRAME_LINE; c.lineWidth = 1.5 / c.Z; c.stroke();
	font(c, 22, 600); c.fillStyle = INK; c.textAlign = 'left'; c.textBaseline = 'middle'; c.fillText(f.title, x + 14, y - TH / 2 + 1);
}
/* Kachel zeichnen: Canvas mit Pixeldichte, Hintergrund, Zoom */
function paint(cv, spec) {
	const dpr = Math.min(2, window.devicePixelRatio || 1), W = spec.w, H = spec.h;
	cv.width = W * dpr; cv.height = H * dpr; cv.style.width = W + 'px'; cv.style.height = H + 'px';
	const c = cv.getContext('2d'); c.DPR = dpr; c.setTransform(dpr, 0, 0, dpr, 0, 0); c.fillStyle = BG; c.fillRect(0, 0, W, H);
	(spec.panels || [{ x: 0, y: 0, w: W, h: H, z: spec.z || 1, ox: spec.ox || 0, oy: spec.oy || 0, draw: spec.draw, label: spec.label }]).forEach(p => {
		c.save(); c.beginPath(); c.rect(p.x, p.y, p.w, p.h); c.clip(); c.translate(p.x + (p.ox || 0), p.y + (p.oy || 0)); c.scale(p.z, p.z); c.Z = p.z; p.draw(c); c.restore();
		if (p.label) { c.font = '12px system-ui, sans-serif'; const lw = c.measureText(p.label).width + 14; rr(c, p.x + 6, p.y + p.h - 26, lw, 20, 10); c.fillStyle = 'rgba(255,255,255,.92)'; c.fill(); c.fillStyle = '#5c5f63'; c.textAlign = 'left'; c.textBaseline = 'middle'; c.fillText(p.label, p.x + 13, p.y + p.h - 16); }
		if (spec.panels) { c.strokeStyle = '#e3e4e6'; c.lineWidth = 1; c.strokeRect(p.x + .5, p.y + .5, p.w - 1, p.h - 1); }
	});
}
Object.assign(window, { PAL, note, shape, connector, anchor, elbowPts, frameA2, paint, drawText, selection, rr, font, INK, BG, tipSize, drawEnd });
