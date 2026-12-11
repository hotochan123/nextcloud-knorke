/* Runde 6b · Seite: Teile D / R / E, Varianten, Links wie #D2, #R1 */
const PARTS6 = {
	D: { label: 'D · Zeitstrahl dicht', V: VD, title: 'Zeitstrahl: viele Ereignisse dicht beieinander', intro: 'Heute stapeln sich Karten an dichten Stellen zu Türmen bis 1430 hoch, Stiele laufen durch fremde Karten, bei mittlerem Zoom bleiben leere Kästen, eingepasst ist es ein Strich. D1–D3 lösen die dichte Stelle verschieden; die Zoomtreppe und die Länge nach Inhalt gelten für alle drei. Beispiele: „Deutsche Geschichte seit 1945“ (40 Ereignisse) und „Herbst 1989“ (16 Ereignisse), Daten aus §4.' },
	R: { label: 'R · Rand des Projektplans', V: VR, title: 'Projektplan: Balken bleiben im Plan', intro: 'Heute lässt sich ein Balken einfach aus dem Plan ziehen und wird dabei unbemerkt eine gewöhnliche Form. In R1–R3 ändert Ziehen nur Datum und Zeile. Die Varianten unterscheiden sich darin, was am Rand passiert und was, wenn ein Balken auf einem anderen landet. Beispiel „Website-Relaunch“ aus §4, Zoom 80 %.' },
	E: { label: 'E · Empfehlung', title: 'Empfehlung · entschieden am 07.12.2026', intro: 'Entschieden wie empfohlen: D3 „Lupe auf der Linie“ für den Zeitstrahl (mit Anker A1 auf der Kante) und R3 „Angebot am Rand“ für den Projektplan. Auch F15–F21 gelten wie empfohlen; F18 wird im Code geprüft. Alle Werte stehen in runde6b.md.' },
};
let ST6 = { p: 'D', v: 'O' };
function parseHash6() {
	const h = (location.hash || '').slice(1).toUpperCase();
	if (h === 'E') return { p: 'E', v: 'E' };
	if (/^[DR]$/.test(h)) return { p: h, v: 'O' };
	if (/^[DR]\d$/.test(h) && PARTS6[h[0]].V[h]) return { p: h[0], v: h };
	return null;
}
function go6(p, v) { ST6 = { p, v }; try { history.replaceState(null, '', '#' + (v === 'O' ? p : v)); localStorage.setItem('knorke-r6b', JSON.stringify(ST6)); } catch (e) { } render6(); window.scrollTo(0, 0); }
function header6() {
	const P = PARTS6[ST6.p], list = P.V ? Object.keys(P.V) : [];
	return `<div class="hrow"><div class="brand">Knorke <span>· Runde 6b</span></div>
	<div class="seg" role="tablist" aria-label="Teil">${Object.entries(PARTS6).map(([k, v]) => `<button role="tab" aria-selected="${ST6.p === k}" data-part="${k}">${v.label}</button>`).join('')}</div>
	${list.length ? `<nav class="pills" aria-label="Varianten"><button data-v="O" aria-current="${ST6.v === 'O'}">Nebeneinander</button>${list.map(c => `<button data-v="${c}" aria-current="${ST6.v === c}" class="code">${c}</button>`).join('')}</nav>` : ''}</div>`;
}
const hero6 = (code, name, desc, V) => `<div class="hero" data-od-id="hero-${code.toLowerCase()}"><div class="bigcode" aria-label="Variante ${code}">${code}</div><div><h2>${name}</h2><p>${desc}</p>${V && V.pro ? proCon(V) : ''}</div></div>`;
function render6() {
	resetTiles();
	document.getElementById('hdr').innerHTML = header6();
	const P = PARTS6[ST6.p], m = document.getElementById('main');
	if (ST6.p === 'E') m.innerHTML = hero6('E', P.title, P.intro) + ePage();
	else if (ST6.v === 'O') m.innerHTML = hero6(ST6.p, P.title, P.intro) + (ST6.p === 'D' ? dOverview() : rOverview());
	else { const v = P.V[ST6.v]; m.innerHTML = hero6(ST6.v, v.name, v.desc, v) + (ST6.p === 'D' ? dPage(ST6.v) : rPage(ST6.v)); }
	m.querySelectorAll('canvas[data-t]').forEach(cv => paint(cv, TILES[+cv.dataset.t]));
}
Object.values(IMGS).forEach(im => { if (!im.complete) im.addEventListener('load', () => document.querySelectorAll('canvas[data-t]').forEach(cv => paint(cv, TILES[+cv.dataset.t]))); });
document.addEventListener('click', e => {
	const p = e.target.closest('[data-part]'); if (p) return go6(p.dataset.part, p.dataset.part === 'E' ? 'E' : 'O');
	const v = e.target.closest('[data-v]'); if (v) return go6(ST6.p, v.dataset.v);
	const g = e.target.closest('[data-go]'); if (g) { e.preventDefault(); return go6(g.dataset.go[0], g.dataset.go); }
});
document.addEventListener('keydown', e => {
	if (e.altKey || e.ctrlKey || e.metaKey || ST6.p === 'E' || (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft')) return;
	const list = ['O', ...Object.keys(PARTS6[ST6.p].V)], i = list.indexOf(ST6.v);
	go6(ST6.p, list[(i + (e.key === 'ArrowRight' ? 1 : -1) + list.length) % list.length]);
});
window.addEventListener('hashchange', () => { const h = parseHash6(); if (h && (h.p !== ST6.p || h.v !== ST6.v)) { ST6 = h; render6(); } });
{ let s = parseHash6(); if (!s) { try { s = JSON.parse(localStorage.getItem('knorke-r6b')); } catch (e) { } } if (s && PARTS6[s.p]) ST6 = s; render6(); }
