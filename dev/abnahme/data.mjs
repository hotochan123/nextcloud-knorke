/**
 * SPDX-FileCopyrightText: 2026 hotochan123
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
/*
 * The acceptance data set (factory job 691): what a real server holds, as a pure plan. dev/abnahme/seed.mjs loads
 * it into a running dev stack; dev/selftest/abnahme.test.mjs checks its figures without a stack.
 *
 * - ACCOUNTS: 12 accounts whose ids are 32 hex digits (as OIDC/Entra makes them), German display names
 * - BOARDS: 40 boards with long German names; their owner (alice or one of four accounts), size, shares, favourite
 * - denseBoard(): "Abnahme: Workshop …", 600+ items: frames full of notes (long texts, tags), shapes with connectors,
 *   tables, mind maps, pictures, texts, a note pad and a chronology of 150+ events over 2025–2026 in eight lanes
 *   (laid one by one through the app's layout, dev/e2e/fixtures/boards6b.mjs chronology); plus its tags, the notes
 *   that get reactions and the comments
 * Everything is deterministic but the item ids (the caller's id function: ulid for a seed, a counter in tests).
 */
import crypto from 'node:crypto'
import { keyBetween } from '../../src/model/zorder.js'
import { chronology, mauerfallPicture, MAUERFALL_SRC } from '../e2e/fixtures/boards6b.mjs'
import { aldrinPicture, ALDRIN_SRC } from '../e2e/fixtures/refboards.mjs'
import { mindmapLayout } from '../../src/model/mindmap.js'
import { tableLayout } from '../../src/model/table.js'
import { QUICK_REACTIONS } from '../../src/model/reactions.js'

/** The title of the dense board (the seed finds it by this title). */
export const DENSE_TITLE = 'Abnahme: Workshop Neuausrichtung Kundenservice Süd 2025–2026'
/**
 * The placeholders of factory.json "abnahme.pages" the seed resolves: the dense board, its public link, the three
 * reference boards and a board of another account that alice may only view (boards()[GETEILT]).
 */
export const PAGE_KEYS = Object.freeze(['board:dicht', 'link:dicht', 'board:ref-chronik', 'board:ref-plan', 'board:ref-notizen', 'board:geteilt'])
/** The index in boards() of the board behind {board:geteilt}: owned by an account, shared with alice to view. */
export const GETEILT = 30
/** The group of all accounts (gid; display name GROUP_NAME). */
export const GROUP = 'abnahme-projektteam'
export const GROUP_NAME = 'Abnahme Projektteam Süd'

/** A small PRNG (mulberry32), so the plan is the same on every run. */
function rng(seed) {
	let a = seed >>> 0
	return () => {
		a = (a + 0x6d2b79f5) >>> 0
		let t = a
		t = Math.imul(t ^ (t >>> 15), t | 1)
		t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
		return ((t ^ (t >>> 14)) >>> 0) / 4294967296
	}
}
const pick = (r, list) => list[Math.floor(r() * list.length)]

const NAMES = [
	'Dr. Annegret Müller-Lüdenscheidt', 'Jörg Weißenbäcker', 'Özlem Yılmaz-Schäfer', 'Hans-Peter Großkopf',
	'Bärbel Käßmann', 'Friederike von Lützow-Oberndorf', 'Mehmet Çelik', 'Sœur Thérèse Duprès',
	'Günther Schönfeld', 'Ännchen Rübsamen', 'Prof. Dr. Maximilian Wüstenhöfer-Strauß', 'Łukasz Wiśniewski',
]

/** @return {{uid: string, name: string}[]} the 12 accounts; uid = 32 hex digits from the name */
export function accounts() {
	return NAMES.map((name) => ({ uid: crypto.createHash('sha256').update('knorke-abnahme:' + name).digest('hex').slice(0, 32), name }))
}

const TOPICS = [
	'Strategieworkshop Digitalisierung der Personalabteilung 2027 – Ergebnisse der Arbeitsgruppen',
	'Retrospektive Einführung der elektronischen Arbeitszeiterfassung im Werk Süd',
	'Kundenreise Schadensmeldung Kfz-Versicherung: Schmerzpunkte und Verbesserungsideen',
	'Quartalsplanung Vertrieb Süddeutschland – Zielvereinbarungen und Maßnahmen',
	'Brainstorming Nachhaltigkeitsbericht: Kennzahlen, Lieferkette, Fuhrpark',
	'Onboarding neuer Mitarbeitender in der Lohnbuchhaltung – Ablauf und Zuständigkeiten',
	'Prozesslandkarte Beschaffung: Bestellanforderung bis Rechnungsprüfung',
	'Ideensammlung Betriebsausflug und Sommerfest der Geschäftsstelle Würzburg',
	'Lessons Learned Umzug des Rechenzentrums nach Nürnberg',
	'Stakeholderanalyse Neubau Verwaltungsgebäude – Bürgerbeteiligung und Genehmigung',
	'Workshop Barrierefreiheit der Kundenportale nach BITV 2.0 – Prüfbericht',
	'Risikoanalyse Informationssicherheit: Schwachstellen, Maßnahmen, Verantwortliche',
	'Sprintplanung Team Schnittstellen – Warenwirtschaft und Bestellübermittlung',
	'Ergebnisse der Mitarbeiterbefragung 2026: Führung, Zusammenarbeit, Arbeitsumgebung',
	'Mindmap Weiterbildungsangebote für Auszubildende aller Abteilungen',
	'Gemeinsame Agenda der Betriebsversammlung im Frühjahr',
	'Übergabeprotokoll Projekt Kundenservice-Chatbot an den Regelbetrieb',
	'Fehlerbaum Ausfall der Telefonanlage am Standort Regensburg – Maßnahmen',
	'Zielbild 2030 für Rechnungswesen und Controlling der Geschäftsstelle',
	'Planung Messeauftritt Fachmesse für Gebäudetechnik in Frankfurt am Main',
	'Abstimmung Datenschutzfolgenabschätzung für die Videoüberwachung der Lagerhalle',
	'Design-Thinking-Sprint: Wie erleichtern wir Älteren die Terminbuchung im Bürgerbüro?',
	'Workshop Wissensmanagement – Wikis, Ablagen und Zuständigkeiten aufräumen',
	'Projektsteckbrief Erneuerung der Heizungsanlage in den Schulgebäuden des Landkreises',
	'Kanban-Board Instandhaltung Fuhrpark und Werkstatt – Störungen und Wartung',
	'Ursachenanalyse der Reklamationen im zweiten Halbjahr – Rückläufer',
	'Moderationsplan Klausurtagung der Geschäftsführung am Tegernsee',
	'Lernreise Agile Verwaltung: Beobachtungen aus drei Kommunen in Württemberg',
	'Feedbackwand Pilotphase Hybride Arbeit – Desk-Sharing und Kernzeiten',
	'Persona-Entwicklung für das neue Mitgliederportal des Sportvereins',
	'Zuständigkeitsmatrix Notfallmanagement bei Hochwasser und Stromausfall',
	'Ideenwettbewerb Energiesparen in Produktion, Verwaltung und Kantine',
	'Kompetenzmodell Teamleitungen – Erwartungen, Beispiele, Entwicklungsschritte',
	'Kommunikationsplan Einführung der neuen Reisekostenrichtlinie',
	'Workshop Serviceversprechen: Was dürfen unsere Kundinnen und Kunden erwarten?',
	'Analyse Wartezeiten in der Ausländerbehörde und Vorschläge zur Entlastung',
	'Roadmap Migration der Dateiablage in die Nextcloud aller Standorte',
	'Bewertungsmatrix Angebote Ausschreibung Reinigungsdienstleistungen 2027',
	'Kurzprotokoll Jour fixe',
	'Übung',
]

/**
 * @return {Array<{title: string, owner: string, notes: number, shares: Array<{uid: string, role: string}>, group: boolean,
 *   favorite: boolean}>} the 40 boards beside the dense one and the reference boards; owner 'alice' or an account uid;
 *   shares: the accounts (and alice) it is shared with
 */
export function boards() {
	const acc = accounts()
	return TOPICS.map((title, i) => {
		const owner = i < 28 ? 'alice' : acc[(i - 28) % 4].uid
		const n = 1 + ((i * 5) % 12)
		const others = acc.filter((a) => a.uid !== owner).map((a) => a.uid)
		const to = []
		if (owner !== 'alice') to.push({ uid: 'alice', role: i % 3 === 0 ? 'view' : 'edit' })
		for (let k = 0; to.length < n && k < others.length; k++) to.push({ uid: others[(i + k) % others.length], role: (i + k) % 3 === 0 ? 'view' : 'edit' })
		return {
			title,
			owner,
			notes: [5, 17, 33].includes(i) ? 0 : 1 + ((i * 7) % 30),
			shares: to,
			group: i % 6 === 1,
			favorite: [0, 3, 8, 21].includes(i),
		}
	})
}

const PHRASES = [
	'Die Schichtleitungen wünschen sich eine Übersicht aller offenen Korrekturanträge auf einen Blick.',
	'Zu viele Klicks bis zur Freigabe.',
	'Die Vertretungsregelung ist unklar, Urlaubsanträge bleiben tagelang liegen, wenn die Teamleitung krank ist.',
	'Kundinnen erwarten eine Rückmeldung innerhalb von 24 Stunden, auch am Wochenende.',
	'Rückrufe werden nicht dokumentiert; die Kollegin in der Spätschicht weiß nichts vom Gespräch am Vormittag.',
	'Vorschlag: gemeinsame Vorlage für Antwortschreiben mit Textbausteinen für die häufigsten Anliegen.',
	'Wer pflegt die Wissensdatenbank? Seit der Umstrukturierung fühlt sich niemand zuständig.',
	'Telefonwarteschleife über fünfzehn Minuten in der Mittagszeit.',
	'Gute Erfahrungen mit dem Rückrufservice in der Pilotfiliale Rosenheim.',
	'Die Schnittstelle zum Abrechnungssystem bricht bei Umlauten im Straßennamen ab (Fehlermeldung „ungültiges Zeichen“).',
	'Schulung für das neue Ticketsystem vor dem Start, nicht danach!',
	'Datenschutz: Gesprächsnotizen dürfen keine Gesundheitsdaten enthalten.',
	'Kennzahl Erstlösungsquote einführen und monatlich im Team besprechen.',
	'Donaudampfschifffahrtsgesellschaftskapitänsmützenbestellformular',
	'Mehr Personal in der Hauptreisezeit, Aushilfen früher einarbeiten.',
	'Beschwerden über unfreundliche Formulierungen in automatischen E-Mails.',
	'Kunden aus Österreich und der Schweiz erhalten Rechnungen mit falscher Mehrwertsteuer.',
	'Idee: Chat auf der Webseite nur zu Servicezeiten anzeigen, sonst Formular.',
	'Ok',
	'Eskalationsweg an die Fachabteilung ist zu lang; Entscheidungen dauern bis zu drei Wochen und die Kundschaft fragt mehrfach nach.',
]

/** A German note text of about `len` characters, from the phrases. */
function noteText(r, len) {
	let s = pick(r, PHRASES)
	while (s.length < len) s += ' ' + pick(r, PHRASES)
	if (s.length > 600) s = s.slice(0, 597).replace(/\s+\S*$/, '') + ' …'
	return s
}

/** The 24 tags of the dense board (names at most 30 characters, TagService TAG_NAME_MAX). */
export const TAG_NAMES = [
	'Dringend', 'Kundenzufriedenheit', 'Prozessverbesserung', 'Datenschutz und Sicherheit', 'Schnittstellen',
	'Personalplanung', 'Schulungsbedarf', 'Quick Win', 'Langfristig', 'Rückfrage an Geschäftsführung',
	'Telefonie', 'Wissensdatenbank', 'Beschwerdemanagement', 'Erreichbarkeit', 'Kennzahlen und Berichte',
	'Österreich und Schweiz', 'Barrierefreiheit', 'Automatisierung', 'Budget 2026 nötig', 'Betriebsrat einbinden',
	'Pilotfiliale Rosenheim', 'Erledigt', 'Verworfen', 'Später prüfen',
]
const TAG_COLORS = ['#e9322d', '#0082c9', '#46ba61', '#f0a30a', '#7b42bc', '#a2a2a2', '#c2185b', '#00897b']
const NOTE_FILLS = ['#ffd6a5', '#caffbf', '#9bf6ff', '#ffadad', '#fdffb6', '#bdb2ff']

/** The eight lanes (categories) of the chronology. */
const CATS = [
	{ id: 'vertrieb', name: 'Vertrieb und Außendienst', color: 'koralle' },
	{ id: 'service', name: 'Kundenservice und Beschwerdemanagement', color: 'salbei' },
	{ id: 'it', name: 'IT und Schnittstellen', color: 'indigo' },
	{ id: 'personal', name: 'Personal und Schulung', color: 'gelb' },
	{ id: 'recht', name: 'Recht, Datenschutz und Betriebsrat', color: 'lila' },
	{ id: 'finanzen', name: 'Finanzen und Controlling', color: 'tuerkis' },
	{ id: 'standorte', name: 'Standorte und Filialen', color: 'orange' },
	{ id: 'kommunikation', name: 'Kommunikation nach innen und außen', color: 'hellblau' },
]
const EVENT_TEXTS = [
	'Auftakt', 'Kick-off mit allen Teamleitungen', 'Erste Kundenbefragung ausgewertet', 'Pilot Rückrufservice in Rosenheim gestartet',
	'Neues Ticketsystem in Betrieb', 'Schulungswoche für alle Mitarbeitenden im Kundenservice an drei Standorten',
	'Betriebsvereinbarung zur Gesprächsaufzeichnung unterschrieben', 'Budgetfreigabe', 'Go-live Chat auf der Webseite',
	'Störung der Telefonanlage\nAm Standort Regensburg fällt die Telefonanlage für zwei Tage aus, Anrufe laufen nach Würzburg',
	'Umzug des Servicecenters in das neue Gebäude am Hauptbahnhof', 'Zwischenbericht an die Geschäftsführung',
	'Kennzahl Erstlösungsquote eingeführt', 'Wissensdatenbank neu strukturiert', 'Messe in Frankfurt',
	'Neue Reisekostenrichtlinie gilt', 'Audit Datenschutz', 'Jahresgespräche', 'Abschluss Pilotphase und Entscheidung über die Ausweitung auf alle Filialen',
	'Sommerfest',
]
const PERIODS = [
	['2025-01-13', '2025-04-30', 'Analysephase mit Kundenbefragung und Prozessaufnahme', 'indigo', false],
	['2025-05-01', '2025-09-30', 'Pilotbetrieb Rückrufservice in der Filiale Rosenheim', 'salbei', true],
	['2025-07-01', '2025-08-31', 'Urlaubszeit', 'grau', true],
	['2025-10-01', '2026-03-31', 'Einführung des neuen Ticketsystems an allen Standorten', 'koralle', false],
	['2026-01-01', '2026-12-31', 'Geschäftsjahr 2026 mit gekürztem Budget für externe Beratung', 'gelb', true],
	['2026-04-01', '2026-10-31', 'Ausweitung auf Österreich und die Schweiz', 'lila', true],
]

const iso = (day) => new Date(Date.UTC(2025, 0, 1) + day * 86400000).toISOString().slice(0, 10)

/** @return {Array} the 156 events of the chronology: [date, text, category letter, data] (boards6b.mjs chronology) */
export function chronicleEvents() {
	const r = rng(691)
	const mauer = { ...mauerfallPicture(), src: MAUERFALL_SRC }
	const moon = { ...aldrinPicture(), src: ALDRIN_SRC }
	const out = []
	for (let i = 0; i < 140; i++) {
		const day = Math.min(729, Math.floor(i * 5.2 + r() * 4))
		const kind = i % 23 === 7 ? { evKind: 'image', ...(i % 2 ? mauer : moon) }
			: i % 19 === 4 ? { evKind: 'big', ...(i % 38 === 4 ? moon : {}) }
				: i % 5 === 2 ? { evKind: 'point' }
					: {}
		out.push([iso(day), pick(r, EVENT_TEXTS), 'P', { cat: CATS[i % CATS.length].id, ...kind }])
	}
	// a dense spot: sixteen events within twelve days of March 2026 (compact cards)
	for (let i = 0; i < 16; i++) out.push([iso(430 + Math.floor(i * 0.75)), pick(r, EVENT_TEXTS), 'P', { cat: CATS[i % 4].id }])
	return out.sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0))
}

/** z keys in order. */
function zs() {
	let k = null
	return () => (k = keyBetween(k, null))
}
/** A random-looking key of 8 of [0-9a-z] from r (tables, mind maps). */
const key8 = (r) => Array.from({ length: 8 }, () => '0123456789abcdefghijklmnopqrstuvwxyz'[Math.floor(r() * 36)]).join('')

function table(r, nCols, nRows) {
	const cols = {}
	const rows = {}
	const cells = {}
	const cz = zs()
	const rz = zs()
	const ck = Array.from({ length: nCols }, () => 'c' + key8(r))
	const rk = Array.from({ length: nRows }, () => 'r' + key8(r))
	ck.forEach((c) => { cols[c] = { o: cz(), w: 160 + Math.floor(r() * 4) * 40 } })
	rk.forEach((k) => { rows[k] = { o: rz() } })
	ck.forEach((c, ci) => {
		cells[c] = {}
		rk.forEach((k, ri) => {
			if (ri === 0) cells[c][k] = ['Maßnahme', 'Verantwortlich', 'Fällig bis', 'Status', 'Aufwand in Personentagen', 'Bemerkung', 'Standort', 'Priorität'][ci % 8]
			else if (r() > 0.1) cells[c][k] = noteText(r, 8 + Math.floor(r() * 120)).slice(0, 200)
		})
	})
	return { cols, rows, cells }
}

function mindmap(r, root, kids) {
	const nodes = {}
	const texts = {}
	const put = (k, n, text) => {
		const b = 'b' + k[1]
		;(nodes[b] ??= {})[k] = n
		;(texts[b] ??= {})[k] = text
	}
	const rootKey = 'n' + key8(r)
	put(rootKey, { o: 'i0' }, root)
	let o = null
	for (const [text, grand] of kids) {
		const k = 'n' + key8(r)
		o = keyBetween(o, null)
		put(k, { o, p: rootKey }, text)
		let og = null
		for (const g of grand) {
			og = keyBetween(og, null)
			put('n' + key8(r), { o: og, p: k }, g)
		}
	}
	return { nodes, texts }
}

/**
 * The dense board.
 *
 * @param {() => string} newId item ids (ulid for a seed)
 * @return {{ops: object[], items: object[], tags: Array<{id: string, name: string, color: string}>, reactNotes: string[],
 *   comments: Array<{item: string, x: number, y: number, text: string}>, chronoId: string}}
 */
export function denseBoard(newId) {
	const r = rng(2026)
	const z = zs()
	const items = []
	const add = (it) => { items.push({ id: newId(), z: z(), r: 0, parent: null, ...it }); return items[items.length - 1] }
	const tags = TAG_NAMES.map((name, i) => ({ id: newId(), name, color: TAG_COLORS[i % TAG_COLORS.length] }))
	const notes = []
	// 12 frames (4 × 3) of 24 notes each
	const FRAME_TITLES = [
		'Schmerzpunkte der Kundinnen und Kunden aus der Befragung im Frühjahr', 'Ideen für schnellere Rückmeldungen',
		'Telefonie und Erreichbarkeit', 'Wissensdatenbank', 'Schulung und Einarbeitung neuer Kolleginnen und Kollegen',
		'Beschwerdemanagement', 'Kennzahlen', 'Österreich und Schweiz: Besonderheiten bei Rechnung und Versand',
		'Datenschutz und Betriebsrat', 'Quick Wins bis Jahresende', 'Offene Fragen an die Geschäftsführung', 'Parkplatz',
	]
	FRAME_TITLES.forEach((title, f) => {
		const fx = (f % 4) * 1500
		const fy = Math.floor(f / 4) * 1100
		const frame = add({ t: 'frame', x: fx, y: fy, w: 1400, h: 1000, data: { title }, style: { fill: '#ffffff' } })
		for (let n = 0; n < 24; n++) {
			notes.push(add({ t: 'sticky', x: fx + 40 + (n % 6) * 220, y: fy + 80 + Math.floor(n / 6) * 225, w: 200, h: 200, parent: frame.id, data: { text: noteText(r, 20 + Math.floor(r() * 580)) }, style: { fill: pick(r, NOTE_FILLS) } }))
		}
	})
	// 22 free notes to the right
	for (let n = 0; n < 22; n++) notes.push(add({ t: 'sticky', x: 6100 + (n % 2) * 220, y: Math.floor(n / 2) * 225, w: 200, h: 200, data: { text: noteText(r, 20 + Math.floor(r() * 300)) }, style: { fill: pick(r, NOTE_FILLS) } }))
	notes.forEach((nt, i) => {
		if (i % 4 === 1) nt.data.tags = Array.from(new Set(Array.from({ length: 1 + (i % 4 === 1 ? Math.floor(r() * 4) : 0) }, () => pick(r, tags).id)))
	})
	// 64 shapes in a block below, 46 connectors between them
	const shapes = []
	const KINDS = ['rect', 'ellipse', 'diamond']
	for (let s = 0; s < 64; s++) {
		shapes.push(add({ t: 'shape', x: (s % 8) * 320, y: 3500 + Math.floor(s / 8) * 220, w: 240, h: 120, data: { kind: KINDS[s % 3], text: noteText(r, 8 + Math.floor(r() * 80)).slice(0, 90) }, style: { fill: '#ffffff', stroke: '#1a1a1a', strokeWidth: 2 } }))
	}
	for (let s = 0; s < 64 && items.filter((i) => i.t === 'connector').length < 46; s++) {
		if (s % 8 !== 7) add({ t: 'connector', x: 0, y: 0, w: 0, h: 0, data: { start: { item: shapes[s].id }, end: { item: shapes[s + 1].id }, route: s % 2 ? 'elbow' : 'straight' }, style: { stroke: '#1a1a1a', strokeWidth: 2, endCap: 'arrow' } })
	}
	// 4 tables side by side, right of the shapes (long cells make them tall)
	let tx = 2800
	;[[6, 20], [8, 14], [5, 12], [7, 16]].forEach(([c, n]) => {
		const data = table(r, c, n)
		const lay = tableLayout({ t: 'table', data, style: {} })
		add({ t: 'table', x: tx, y: 3500, w: Math.ceil(lay.w), h: Math.ceil(lay.h), data, style: {} })
		tx += Math.ceil(lay.w) + 200
	})
	// 2 mind maps
	const MIND = [
		['Kundenservice 2026', [['Erreichbarkeit', ['Telefon', 'Chat', 'Rückrufservice', 'Servicezeiten am Samstag']], ['Qualität', ['Erstlösungsquote', 'Antwortvorlagen', 'Wissensdatenbank']], ['Menschen', ['Schulung', 'Einarbeitung', 'Vertretungsregeln']], ['Technik', ['Ticketsystem', 'Schnittstelle Abrechnung', 'Telefonanlage Regensburg']]]],
		['Beschwerden', [['Ursachen', ['Wartezeit', 'Falsche Rechnung', 'Unfreundliche E-Mails', 'Lieferverzug']], ['Wege', ['Telefon', 'Brief', 'Formular auf der Webseite']], ['Antwort', ['innerhalb von 24 Stunden', 'mit Namen', 'mit Lösungsvorschlag', 'Nachfassen nach einer Woche']], ['Auswertung', ['monatlich', 'nach Standort']], ['Verantwortung', ['Teamleitung', 'Qualitätsmanagement']]]],
	]
	let my = 5500
	MIND.forEach(([root, kids]) => {
		const data = mindmap(r, root, kids)
		const lay = mindmapLayout({ t: 'mindmap', data, style: {} })
		add({ t: 'mindmap', x: 0, y: my, w: Math.ceil(lay.w), h: Math.ceil(lay.h), data, style: {} })
		my += Math.ceil(lay.h) + 200
	})
	// 6 pictures
	const pics = [mauerfallPicture(), aldrinPicture()]
	for (let p = 0; p < 6; p++) {
		const pic = pics[p % 2]
		add({ t: 'shape', x: 6700 + (p % 2) * 520, y: Math.floor(p / 2) * 520, w: 480, h: 480 * (p % 2 ? 403 / 400 : 0.66), data: { kind: 'image', img: pic.img }, style: {} })
	}
	// 10 texts and a note pad
	for (let t = 0; t < 10; t++) add({ t: 'text', x: (t % 5) * 1200, y: -160 - Math.floor(t / 5) * 60, w: 1000, h: 31, data: { text: noteText(r, 30 + t * 6).slice(0, 110) }, style: { fontSize: 24, color: '#1a1a1a', align: 'left' } })
	add({ t: 'pad', x: 6100, y: 2700, w: 200, h: 200, data: { title: 'Ideensammlung der Auszubildenden aus allen Abteilungen' }, style: { fill: '#ffd6a5' } })
	// the chronology, below everything
	const ch = chronology('Chronik des Projekts Kundenservice Süd 2025–2026', { start: '2025-01-01', unit: 'month', scale: 'even', v: 2, cats: CATS.map((c) => ({ ...c })) }, 96 + 25 * 80, chronicleEvents(), PERIODS, 'X', newId, true)
	// its top 400 below the lowest item so far
	const bottom = Math.max(...items.map((i) => i.y + i.h))
	const dy = bottom + 400 - Math.min(...ch.items.map((i) => i.y))
	let zLast = items[items.length - 1].z
	for (const it of ch.items) {
		zLast = keyBetween(zLast, null)
		items.push({ ...it, y: it.y + dy, z: zLast })
	}
	const reactNotes = notes.filter((_, i) => i % 5 === 0).map((n) => n.id)
	const comments = []
	for (let c = 0; c < 45; c++) {
		const nt = notes[(c * 7) % notes.length]
		comments.push({ item: nt.id, x: nt.x + 180, y: nt.y + 10, text: noteText(r, 20 + Math.floor(r() * 300)).slice(0, 400) })
	}
	const ops = items.map(({ id, t, ...p }) => ({ o: 'put', id, t, p }))
	return { ops, items, tags, reactNotes, comments, chronoId: ch.id }
}

/** @return {string[]} the emoji of reaction k of a note (hex code points, reactions.js) */
export const reactionEmoji = (k) => QUICK_REACTIONS[k % QUICK_REACTIONS.length]

/**
 * Ops in batches of at most n ops (Limits::MAX_OPS = 200) and about `bytes` of JSON (Limits::MAX_BODY_BYTES = 1 MiB
 * per request); frames before their children, as built.
 */
export function batches(ops, n = 200, bytes = 600000) {
	const out = []
	let cur = []
	let size = 0
	for (const op of ops) {
		const s = JSON.stringify(op).length
		if (cur.length && (cur.length >= n || size + s > bytes)) {
			out.push(cur)
			cur = []
			size = 0
		}
		cur.push(op)
		size += s
	}
	if (cur.length) out.push(cur)
	return out
}

/** The few notes of a plain board of the list. */
export function smallBoardOps(newId, count, seed) {
	const r = rng(seed)
	const z = zs()
	const ops = []
	for (let i = 0; i < count; i++) {
		ops.push({ o: 'put', id: newId(), t: 'sticky', p: { x: (i % 6) * 220, y: Math.floor(i / 6) * 225, w: 200, h: 200, r: 0, z: z(), parent: null, data: { text: noteText(r, 15 + Math.floor(r() * 200)) }, style: { fill: pick(r, NOTE_FILLS) } } })
	}
	return ops
}
