/* Runde 6 · Rahmen um die Leinwand: Frame nach §2.1, Symbole (Phosphor Regular als Path2D),
   Leisten und Menüs (Nextcloud-Vue-Maße: 44 hoch, Tablet 52, Radius 12, ein weicher Schatten, kein Rand),
   Plaketten beim Ziehen, Geister, Zeiger. Alles, was Bedienung ist, hat Bildschirmgröße (÷ Zoom). */
const MUTED = '#5c5f63', LINE = '#3d4044', HAIR = '#e0e0dd', WHITE = '#ffffff';
const PATHS = {};
function icon(c, name, x, y, size = 20, color = INK) {
	const ds = ICONS[name]; if (!ds) return;
	if (!PATHS[name]) PATHS[name] = ds.map(d => new Path2D(d));
	c.save(); c.translate(x, y); c.scale(size / 256, size / 256); c.fillStyle = color; PATHS[name].forEach(p => c.fill(p)); c.restore();
}
/* Text, der nur ab einer lesbaren Bildschirmgröße gezeichnet wird (Zoomregel: unter 7 px fällt er weg) */
const readable = (c, size, min = 7) => size * c.Z >= min;
function txt(c, t, x, y, size, o = {}) {
	if (!o.always && !readable(c, size, o.min)) return 0;
	font(c, size, o.wt || 400); c.fillStyle = o.color || INK; c.textAlign = o.align || 'left'; c.textBaseline = o.base || 'middle';
	if (o.maxW) { let s = t; if (c.measureText(s).width > o.maxW) { while (s.length > 1 && c.measureText(s + '…').width > o.maxW) s = s.slice(0, -1); s += '…'; } t = s; }
	c.fillText(t, x, y); return c.measureText(t).width;
}
function tw(c, t, size, wt = 400) { font(c, size, wt); return c.measureText(t).width; }

/* ── Frame nach §2.1: Reiter oben links (40 hoch, Arial 22 halbfett), Umriss um Reiter und Frame wie eine Karteikarte ── */
function frame(c, f) {
	const { x, y, w, h } = f, col = PAL[f.color || 'weiss'], r = 8, TH = 40, edge = f.color && f.color !== 'weiss' ? col[1] : PAL.grau[1];
	font(c, 22, 600); const tw2 = Math.min(w - 16, c.measureText(f.title).width + 32);
	const P = () => { c.beginPath(); c.moveTo(x, y + h - r); c.lineTo(x, y - TH + r); c.arcTo(x, y - TH, x + r, y - TH, r); c.lineTo(x + tw2 - r, y - TH); c.arcTo(x + tw2, y - TH, x + tw2, y - TH + r, r); c.lineTo(x + tw2, y - r); c.arcTo(x + tw2, y, x + tw2 + r, y, r); c.lineTo(x + w - r, y); c.arcTo(x + w, y, x + w, y + r, r); c.lineTo(x + w, y + h - r); c.arcTo(x + w, y + h, x + w - r, y + h, r); c.lineTo(x + r, y + h); c.arcTo(x, y + h, x, y + h - r, r); c.closePath(); };
	if (f.flat) { rr(c, x, y - TH, w, h + TH, r); c.fillStyle = col[0]; c.fill(); c.strokeStyle = edge; c.lineWidth = 2 / c.Z; c.stroke(); return; }
	P(); c.fillStyle = col[0]; c.fill();
	P(); c.strokeStyle = edge; c.lineWidth = Math.max(1.5, 1 / c.Z); c.stroke();
	if (readable(c, 22, 5)) txt(c, f.title, x + 16, y - TH / 2 + 1, 22, { wt: 600, always: true, maxW: tw2 - 28 });
}

/* ── Leisten (HTML in Knorke; hier gezeichnet, damit die Bildfolgen vollständig sind) ── */
const SH = { y: 2, blur: 10, a: .16 };
function island(c, x, y, w, h, r = 12) {
	c.save(); c.shadowColor = 'rgba(0,0,0,.16)'; c.shadowBlur = 12 * c.DPR; c.shadowOffsetY = 2 * c.DPR;
	rr(c, x, y, w, h, r); c.fillStyle = WHITE; c.fill(); c.restore();
}
/* Werkzeugleiste links (wie heute, Screenshot 02) mit optionalem neuem Werkzeug */
function toolbar(c, x, y, o = {}) {
	const items = o.items || ['cursor', 'hand', '|', 'note', 'shapes', 'text-t', 'pen-nib', 'flow-arrow', 'frame-corners', 'plus-square'];
	const B = o.touch ? 52 : 44, H = items.reduce((s, i) => s + (i === '|' ? 12 : B), 8);
	island(c, x, y, B + 8, H);
	let yy = y + 4;
	for (const it of items) {
		if (it === '|') { c.fillStyle = HAIR; c.fillRect(x + 12, yy + 5.5, B - 16, 1); yy += 12; continue; }
		const on = o.active === it, hov = o.hover === it;
		if (on || hov) { rr(c, x + 4, yy, B, B, 10); c.fillStyle = on ? SEL : '#ededeb'; c.fill(); }
		icon(c, it, x + 4 + (B - 20) / 2, yy + (B - 20) / 2, 20, on ? WHITE : INK);
		if (o.badge === it) { rr(c, x + B - 4, yy + 2, 30, 16, 8); c.fillStyle = PAL.koralle[1]; c.fill(); txt(c, 'Neu', x + B + 11, yy + 10, 10, { wt: 700, color: WHITE, align: 'center', always: true }); }
		if (o.caret !== false && ['note', 'shapes', 'pen-nib', 'flow-arrow', 'frame-corners', 'calendar-dots'].includes(it)) { c.beginPath(); c.moveTo(x + B, yy + B - 6); c.lineTo(x + B, yy + B - 2); c.lineTo(x + B - 4, yy + B - 2); c.closePath(); c.fillStyle = on ? WHITE : INK; c.fill(); }
		yy += B;
	}
	return { w: B + 8, h: H };
}
/* Kontextleiste: Teile {i:icon}, {sw:farbe}, {f:'Start', v:'4. Jan. 2027', i:'calendar-blank', w}, {t:'Text'}, '|', {chip:'Woche', caret:true} */
function ctxbar(c, x, y, parts, o = {}) {
	const B = o.touch ? 52 : 44, pad = 4;
	const width = p => p === '|' ? 9 : p.i && !p.f && !p.t ? B : p.sw ? B : p.f ? (p.w || 150) : p.chip ? tw(c, p.chip, 14) + (p.caret ? 44 : 28) : p.t ? tw(c, p.t, 14, p.wt || 400) + 24 + (p.i ? 26 : 0) : B;
	const W = parts.reduce((s, p) => s + width(p), 2 * pad);
	const x0 = o.align === 'center' ? x - W / 2 : x;
	island(c, x0, y, W, B + 2 * pad);
	let xx = x0 + pad;
	for (const p of parts) {
		const w = width(p), cy = y + pad + B / 2;
		if (p === '|') { c.fillStyle = HAIR; c.fillRect(xx + 4, y + 14, 1, B + 2 * pad - 28); xx += w; continue; }
		if (p.on) { rr(c, xx + 2, y + pad, w - 4, B, 10); c.fillStyle = SEL; c.fill(); }
		else if (p.hov) { rr(c, xx + 2, y + pad, w - 4, B, 10); c.fillStyle = '#ededeb'; c.fill(); }
		if (p.sw) { c.beginPath(); c.arc(xx + w / 2, cy, 11, 0, 7); c.fillStyle = PAL[p.sw][0]; c.fill(); c.strokeStyle = PAL[p.sw][1]; c.lineWidth = 1.5; c.stroke(); }
		else if (p.f) {
			/* Feld: Beschriftung klein darüber, Wert, Symbol rechts. Fokus: 2 px Hauptfarbe */
			rr(c, xx + 4, y + pad + 4, w - 8, B - 8, 8); c.fillStyle = WHITE; c.fill(); c.strokeStyle = p.focus ? SEL : '#8a8c8e'; c.lineWidth = p.focus ? 2 : 1; c.stroke();
			txt(c, p.f, xx + 14, y + pad + 13, 10, { color: MUTED, always: true });
			txt(c, p.v, xx + 14, y + pad + 27, 14, { always: true, wt: p.focus ? 700 : 400, maxW: w - (p.i ? 50 : 28) });
			if (p.i) icon(c, p.i, xx + w - 30, cy - 9, 18, INK);
		}
		else if (p.chip) { txt(c, p.chip, xx + 14, cy, 14, { always: true, color: p.on ? WHITE : INK }); if (p.caret) icon(c, 'caret-down', xx + w - 26, cy - 8, 16, p.on ? WHITE : INK); }
		else if (p.t) { let tx = xx + 12; if (p.i) { icon(c, p.i, tx, cy - 10, 20, p.on ? WHITE : INK); tx += 26; } txt(c, p.t, tx, cy, 14, { always: true, wt: p.wt || 400, color: p.on ? WHITE : INK }); }
		else if (p.i) icon(c, p.i, xx + (w - 20) / 2, cy - 10, 20, p.on ? WHITE : INK);
		xx += w;
	}
	return { x: x0, w: W, h: B + 2 * pad };
}
/* Menü / Popover: Einträge {i, t, sub, on, sep, head} */
function menu(c, x, y, items, o = {}) {
	const W = o.w || 260, B = o.touch ? 52 : 44;
	const H = items.reduce((s, it) => s + (it.sep ? 9 : it.head ? 30 : it.big ? it.big : B), 12);
	island(c, x, y, W, H, 12);
	let yy = y + 6;
	for (const it of items) {
		if (it.sep) { c.fillStyle = HAIR; c.fillRect(x + 12, yy + 4, W - 24, 1); yy += 9; continue; }
		if (it.head) { txt(c, it.head, x + 16, yy + 16, 12, { wt: 700, color: MUTED, always: true }); yy += 30; continue; }
		const h = it.big || B;
		if (it.on || it.hov) { rr(c, x + 6, yy, W - 12, h, 8); c.fillStyle = it.on ? '#e3eff6' : '#ededeb'; c.fill(); }
		if (it.draw) it.draw(c, x + 12, yy, W - 24, h);
		else {
			if (it.i) icon(c, it.i, x + 16, yy + h / 2 - 10, 20, INK);
			txt(c, it.t, x + (it.i ? 48 : 16), yy + h / 2 - (it.sub ? 8 : 0), 14, { always: true, wt: it.on ? 700 : 400 });
			if (it.sub) txt(c, it.sub, x + (it.i ? 48 : 16), yy + h / 2 + 10, 12, { color: MUTED, always: true });
			if (it.key) txt(c, it.key, x + W - 18, yy + h / 2, 12, { color: MUTED, align: 'right', always: true });
			if (it.check) icon(c, 'check', x + W - 34, yy + h / 2 - 9, 18, SEL);
		}
		yy += h;
	}
	return { w: W, h: H };
}
/* Plakette beim Ziehen: dunkel, weiße Schrift (15,9 : 1), Bildschirmgröße */
function plakette(c, x, y, text, o = {}) {
	const z = c.Z, s = 13 / z; font(c, s, 700); const w = c.measureText(text).width + 20 / z, h = 28 / z;
	const bx = o.align === 'left' ? x : o.align === 'right' ? x - w : x - w / 2, by = o.below ? y + 8 / z : y - h - 8 / z;
	rr(c, bx, by, w, h, 8 / z); c.fillStyle = INK; c.fill();
	c.fillStyle = WHITE; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(text, bx + w / 2, by + h / 2 + .5 / z);
	return { x: bx, y: by, w, h };
}
/* Hinweis-Text unter einem Objekt (z. B. "Zieh hier einen Balken auf"), Bildschirmgröße */
function hint(c, x, y, text, o = {}) { const z = c.Z; txt(c, text, x, y, (o.size || 13) / z, { color: o.color || MUTED, align: o.align || 'left', wt: o.wt || 400, always: true }); }
/* runder "+"-Knopf nach §2.1: gefüllter Kreis 24 px (Stift 32 → Trefferfläche 44) */
function plusBtn(c, x, y, o = {}) { const z = c.Z, r = (o.touch ? 16 : 12) / z; c.beginPath(); c.arc(x, y, r, 0, 7); c.fillStyle = o.color || SEL; c.fill(); icon(c, 'plus', x - r * .66, y - r * .66, r * 1.32, WHITE); }
/* Pill-Knopf auf der Leinwand ("+ Balken hier"), Bildschirmgröße, Höhe 44 (Tablet) oder 32 */
function pillBtn(c, x, y, text, o = {}) {
	const z = c.Z, h = (o.touch ? 44 : 32) / z, s = 14 / z; font(c, s, 700); const w = c.measureText(text).width + (o.i ? 52 : 28) / z;
	const bx = o.align === 'center' ? x - w / 2 : x;
	c.save(); c.shadowColor = 'rgba(0,0,0,.16)'; c.shadowBlur = 10 * c.DPR; c.shadowOffsetY = 2 * c.DPR; rr(c, bx, y, w, h, h / 2); c.fillStyle = o.solid ? SEL : WHITE; c.fill(); c.restore();
	let tx = bx + 14 / z; if (o.i) { icon(c, o.i, tx, y + h / 2 - 10 / z, 20 / z, o.solid ? WHITE : SEL); tx += 26 / z; }
	font(c, s, 700); c.fillStyle = o.solid ? WHITE : SEL; c.textAlign = 'left'; c.textBaseline = 'middle'; c.fillText(text, tx, y + h / 2 + .5 / z);
	return { x: bx, w, h };
}
function toast(c, x, y, text, o = {}) {
	const s = 14; font(c, s, 400); const w = Math.min(o.maxW || 520, c.measureText(text).width + 56), h = 44;
	island(c, x - w / 2, y, w, h, 12); icon(c, o.i || 'check-circle', x - w / 2 + 14, y + 12, 20, o.ic || PAL.salbei[1]);
	txt(c, text, x - w / 2 + 42, y + h / 2, s, { always: true, maxW: w - 56 });
}
/* Zeiger: Maus, Stift, Finger (Bildschirmgröße) */
function pointer(c, x, y, kind = 'mouse') {
	const z = c.Z; c.save(); c.translate(x, y); c.scale(1 / z, 1 / z);
	if (kind === 'mouse') { c.beginPath(); c.moveTo(0, 0); c.lineTo(0, 17); c.lineTo(4.5, 13); c.lineTo(8, 20); c.lineTo(10.5, 19); c.lineTo(7.2, 12.2); c.lineTo(12.5, 12); c.closePath(); c.fillStyle = INK; c.fill(); c.strokeStyle = WHITE; c.lineWidth = 1.5; c.stroke(); }
	else if (kind === 'grab') { icon(c, 'hand', -10, -10, 22, INK); }
	else if (kind === 'pen') { c.rotate(-.6); c.fillStyle = '#2b2d30'; rr(c, -4, -46, 8, 40, 3); c.fill(); c.beginPath(); c.moveTo(-4, -6); c.lineTo(4, -6); c.lineTo(0, 0); c.closePath(); c.fill(); c.rotate(.6); c.beginPath(); c.arc(0, 0, 9, 0, 7); c.strokeStyle = 'rgba(0,103,158,.45)'; c.lineWidth = 2; c.stroke(); }
	else if (kind === 'finger') { c.beginPath(); c.arc(0, 0, 18, 0, 7); c.fillStyle = 'rgba(25,27,29,.14)'; c.fill(); c.strokeStyle = 'rgba(25,27,29,.4)'; c.lineWidth = 1.5; c.stroke(); }
	c.restore();
}
/* Bewegungsspur zwischen zwei Punkten (für Bildfolgen: "von hier nach dort ziehen") */
function trail(c, a, b) { const z = c.Z; c.save(); c.setLineDash([4 / z, 4 / z]); c.strokeStyle = SEL; c.lineWidth = 2 / z; c.beginPath(); c.moveTo(a[0], a[1]); c.lineTo(b[0], b[1]); c.stroke(); c.setLineDash([]); c.beginPath(); c.arc(a[0], a[1], 4 / z, 0, 7); c.fillStyle = SEL; c.fill(); c.restore(); }
/* Dialog (Radius 16) */
function dialog(c, x, y, w, h, title) { island(c, x, y, w, h, 16); txt(c, title, x + 24, y + 30, 18, { wt: 700, always: true }); icon(c, 'x', x + w - 40, y + 20, 20, INK); }
/* Avatar (Personen des Boards): Kreis mit Initialen */
function avatar(c, x, y, r, ini, col = 'indigo') { c.beginPath(); c.arc(x, y, r, 0, 7); c.fillStyle = WHITE; c.fill(); c.strokeStyle = PAL[col][1]; c.lineWidth = Math.max(1.5, r / 9); c.stroke(); txt(c, ini, x, y + .5, r * .78, { wt: 700, color: PAL[col][1], align: 'center' }); }
/* Bild zeichnen mit Radius oben (ganzer Bildausschnitt, Seitenverhältnis fest) */
function picture(c, key, x, y, w, h, r = 0, corners = 'all') {
	const im = IMGS[key];
	c.save();
	if (corners === 'top') { c.beginPath(); c.moveTo(x, y + h); c.lineTo(x, y + r); c.arcTo(x, y, x + r, y, r); c.lineTo(x + w - r, y); c.arcTo(x + w, y, x + w, y + r, r); c.lineTo(x + w, y + h); c.closePath(); } else rr(c, x, y, w, h, r);
	c.clip();
	if (im && im.complete && im.naturalWidth) c.drawImage(im, x, y, w, h); else { c.fillStyle = '#d6d6d3'; c.fillRect(x, y, w, h); }
	c.restore();
}
Object.assign(window, { MUTED, LINE, HAIR, WHITE, icon, txt, tw, readable, frame, island, toolbar, ctxbar, menu, plakette, hint, plusBtn, pillBtn, toast, pointer, trail, dialog, avatar, picture });
