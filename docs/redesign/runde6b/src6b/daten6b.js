/* Runde 6b · Daten aus UEBERGABE-6b §4 und Maßstab (gleichmäßig oder mit Lupe) */
CATS.kultur = { n: 'Kultur', col: 'orange' };
const CK = { P: 'politik', G: 'gesellschaft', T: 'technik', K: 'kultur' };
const EV = (t, y, m, d, c, i, k = 'card', img) => ({ t, d: D(y, m, d), cat: CK[c], k, i, img });
function makeDG() {
	return {
		title: 'Deutsche Geschichte seit 1945', unit: 'year', a: D(1945, 1, 1), b0: D(2026, 1, 1),
		events: [
			EV('Kriegsende', 1945, 5, 8, 'P', 'flag'), EV('Währungsreform', 1948, 6, 20, 'P', 'coins'), EV('Berlin-Blockade beginnt', 1948, 6, 24, 'P', 'lock-simple'),
			EV('Grundgesetz', 1949, 5, 23, 'P', 'scroll', 'big'), EV('Gründung der DDR', 1949, 10, 7, 'P', 'flag-banner'), EV('Wunder von Bern', 1954, 7, 4, 'K', 'star'),
			EV('VW Käfer Nr. 1 000 000', 1955, 8, 5, 'G', 'tag'), EV('Römische Verträge', 1957, 3, 25, 'P', 'handshake'),
			EV('Mauerbau', 1961, 8, 13, 'P', 'wall'), EV('Spiegel-Affäre', 1962, 10, 26, 'P', 'article'), EV('Kennedy in Berlin', 1963, 6, 26, 'P', 'chat-circle'),
			EV('Farbfernsehen startet', 1967, 8, 25, 'T', 'palette'), EV('Attentat auf Dutschke', 1968, 4, 11, 'G', 'users-three'), EV('Mondlandung im Fernsehen', 1969, 7, 21, 'T', 'rocket'),
			EV('Kniefall von Warschau', 1970, 12, 7, 'P', 'person'), EV('Olympia-Attentat München', 1972, 9, 5, 'G', 'warning'),
			EV('Weltmeister 1974', 1974, 7, 7, 'K', 'star'), EV('Deutscher Herbst', 1977, 10, 18, 'P', 'bank'), EV('Grüne im Bundestag', 1983, 3, 6, 'P', 'users'), EV('Tschernobyl', 1986, 4, 26, 'T', 'warning'),
			EV('Ungarn öffnet die Grenze', 1989, 5, 2, 'P', 'path'), EV('Paneuropäisches Picknick', 1989, 8, 19, 'P', 'users-three'), EV('Montagsdemo Leipzig', 1989, 10, 9, 'G', 'users'),
			EV('Alexanderplatz-Demo', 1989, 11, 4, 'G', 'users'), EV('Mauerfall', 1989, 11, 9, 'P', 'wall', 'image', 'mauer'), EV('Brandenburger Tor offen', 1989, 12, 22, 'P', 'arrows-horizontal'),
			EV('Volkskammerwahl', 1990, 3, 18, 'P', 'check-circle'), EV('Währungsunion', 1990, 7, 1, 'P', 'coins'), EV('Weltmeister 1990', 1990, 7, 8, 'K', 'star'),
			EV('Zwei-plus-Vier-Vertrag', 1990, 9, 12, 'P', 'handshake'), EV('Deutsche Einheit', 1990, 10, 3, 'P', 'flag', 'big'), EV('Hauptstadtbeschluss', 1991, 6, 20, 'P', 'bank'),
			EV('Euro als Buchgeld', 1999, 1, 1, 'G', 'currency-eur'), EV('Euro als Bargeld', 2002, 1, 1, 'G', 'coins'), EV('Erste Bundeskanzlerin', 2005, 11, 22, 'P', 'user'),
			EV('Sommermärchen', 2006, 6, 9, 'K', 'star'), EV('Atomausstieg beschlossen', 2011, 3, 11, 'T', 'lightbulb'), EV('Weltmeister 2014', 2014, 7, 13, 'K', 'star'),
			EV('Grenzöffnung für Geflüchtete', 2015, 9, 4, 'G', 'globe'), EV('Erster Lockdown', 2020, 3, 22, 'G', 'virus'),
		],
		periods: [
			{ t: 'Bonner Republik', a: D(1949, 5, 23), b: D(1990, 10, 3), col: 'indigo', lvl: 0, label: '1949–1990' },
			{ t: 'Wirtschaftswunder', a: D(1950, 1, 1), b: D(1967, 1, 1), col: 'salbei', lvl: 1, label: '1950–1966' },
			{ t: 'Kalter Krieg', a: D(1947, 1, 1), b: D(1992, 1, 1), col: 'grau', lvl: 2, label: '1947–1991' },
		],
	};
}
function makeHB() {
	const E = (t, m, d, c, i, k, img) => EV(t, 1989, m, d, c, i, k, img);
	return {
		title: 'Herbst 1989', unit: 'month', a: D(1989, 9, 1), b0: D(1990, 9, 1),
		events: [
			E('Erste Montagsdemo', 9, 4, 'G', 'users'), E('Genscher in Prag', 9, 30, 'P', 'chat-circle'),
			E('40 Jahre DDR', 10, 7, 'P', 'flag-banner'), E('Leipzig: 70 000', 10, 9, 'G', 'users'), E('Leipzig: 120 000', 10, 16, 'G', 'users'), E('Honecker tritt zurück', 10, 18, 'P', 'user'),
			E('Alexanderplatz', 11, 4, 'G', 'users'), E('Regierung tritt zurück', 11, 7, 'P', 'bank'), E('Politbüro tritt zurück', 11, 8, 'P', 'bank'), E('Mauerfall', 11, 9, 'P', 'wall', 'big'),
			E('Kohl in Berlin', 11, 10, 'P', 'chat-circle'), E('Modrow Ministerpräsident', 11, 13, 'P', 'user'), E('Zehn-Punkte-Programm', 11, 28, 'P', 'list'),
			E('Führungsanspruch gestrichen', 12, 1, 'P', 'scroll'), E('Runder Tisch', 12, 7, 'P', 'users-three'), E('Brandenburger Tor', 12, 22, 'G', 'arrows-horizontal'),
		],
		periods: [{ t: 'Egon Krenz Generalsekretär', a: D(1989, 10, 18), b: D(1989, 12, 3), col: 'koralle', lvl: 0, label: '18. Okt. – 3. Dez.' }],
	};
}
const DG = makeDG(), HB = makeHB();

/* Projektplan „Website-Relaunch“ wie im Bild 20 (12 Wochen ab 4. Jan. 2027) */
function makeP6() {
	return {
		title: 'Website-Relaunch', start: D(2027, 1, 4), unit: 'week', n: 12, today: null,
		rows: [
			{ name: 'Konzept', col: 'hellblau', bars: [{ t: 'Anforderungen', s: D(2027, 1, 4), e: D(2027, 1, 15), p: 100 }, { t: 'Workshop Zielgruppen', s: D(2027, 1, 18), e: D(2027, 1, 29), p: 60 }] },
			{ name: 'Design', col: 'rosa', bars: [{ t: 'Wireframes', s: D(2027, 1, 25), e: D(2027, 2, 5), p: 40 }, { t: 'Visuelles Design', s: D(2027, 2, 8), e: D(2027, 2, 19) }], ms: [{ t: 'Design-Freigabe', d: D(2027, 2, 25) }] },
			{ name: 'Entwicklung', col: 'salbei', bars: [{ t: 'Frontend-Umsetzung', s: D(2027, 2, 15), e: D(2027, 3, 12) }] },
			{ name: 'Test', col: 'orange', bars: [{ t: 'Nutzertests', s: D(2027, 3, 8), e: D(2027, 3, 19) }] },
			{ name: 'Launch', col: 'lila', bars: [{ t: 'Schulung Redaktion', s: D(2027, 3, 1), e: D(2027, 3, 19) }], ms: [{ t: 'Go-live', d: D(2027, 3, 25), all: true }] },
		],
		deps: [['Visuelles Design', 'Frontend-Umsetzung'], ['Frontend-Umsetzung', 'Nutzertests']],
	};
}
const P6 = makeP6();

/* ── Maßstab: Tag → x. Lupen {a, b, k} dehnen einen Abschnitt k-fach ── */
const PPD = u => u === 'year' ? 80 / 365.2425 : 80 / 30.436875;
function mkScale(CH, o = {}) {
	const ppd = o.ppd || PPD(CH.unit), pad = o.pad ?? 48, a = o.a ?? CH.a, b = o.b ?? CH.b0, lens = o.lens || [];
	const X = d => { let x = (d - a) * ppd; for (const l of lens) x += Math.max(0, Math.min(d, l.b) - l.a) * ppd * (l.k - 1); return pad + x; };
	const kAt = d => { for (const l of lens) if (d >= l.a && d < l.b) return l.k; return 1; };
	return { X, kAt, a, b, ppd, pad, lens, x0: X(a), x1: X(b) };
}
/* Linie endet kurz nach dem letzten Ereignis (D-h) */
const endOf = CH => { const l = Math.max(...CH.events.map(e => e.d)); if (CH.unit === 'year') return D(DT(l).getUTCFullYear() + 1, 1, 1); const t = DT(l + 7); return D(t.getUTCFullYear(), t.getUTCMonth() + 2, 1); };
const mondayOf = n => n - (DT(n).getUTCDay() + 6) % 7;
/* Dichte Stellen: Nachbarn näher als thr px (gleichmäßiger Maßstab) bilden eine Kette; ab 4 ist es eine dichte Stelle */
function clustersOf(evs, X, thr = 36, min = 4) {
	const out = []; let cur = [];
	evs.forEach((e, i) => { if (i && X(e.d) - X(evs[i - 1].d) >= thr) { out.push(cur); cur = []; } cur.push(e); });
	if (cur.length) out.push(cur);
	return out.filter(g => g.length >= min);
}
/* Lupe je dichter Stelle: auf ganze Jahre (Jahreslinie) bzw. Wochen (Monatslinie) gerundet; k so, dass die Karten in je eine Reihe oben und unten passen; 2 … 8 */
function lensFor(CH, cl, base) {
	const L = cl.map(g => {
		let a = g[0].d, b = g[g.length - 1].d;
		if (CH.unit === 'year') { a = D(DT(a).getUTCFullYear(), 1, 1); b = D(DT(b).getUTCFullYear() + 1, 1, 1); } else { a = mondayOf(a); b = mondayOf(b) + 7; }
		const need = g.reduce((s, e) => s + (e.k === 'big' ? 248 : e.k === 'image' ? 168 : 140) + 12, 0) / 2;
		return { a, b, k: Math.max(2, Math.min(8, Math.ceil(need / ((b - a) * base.ppd)))), n: g.length };
	});
	return L.filter((l, i) => !i || l.a >= L[i - 1].b);
}
/* Kurzformen für Zeiträume */
const yr = n => DT(n).getUTCFullYear();
function spanTxt(CH, a, b, long) {
	if (CH.unit === 'year') return yr(a) === yr(b) ? String(yr(a)) : long ? `${MON_S[DT(a).getUTCMonth()]} ${yr(a)} – ${MON_S[DT(b).getUTCMonth()]} ${yr(b)}` : `${yr(a)}–${yr(b)}`;
	return fmtRange(a, b);
}
Object.assign(window, { CK, makeDG, makeHB, DG, HB, makeP6, P6, PPD, mkScale, endOf, mondayOf, clustersOf, lensFor, spanTxt, yr });
