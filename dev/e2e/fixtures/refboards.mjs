/**
 * SPDX-FileCopyrightText: 2026 hotochan123
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
/*
 * The reference boards of the layout check (factory job 637): fixed boards with real content, built through the
 * app's own code, on which E125 (scenarios/refboards.mjs) checks in every job that no text lies over another text or
 * a picture, and takes the fixed set of screenshots the reviews compare with main.
 *
 * - "Referenz Chronik": a year line from 1945 with long German names that wrap or get cut, every kind of event
 *   (point, card, picture card, key event with and without picture, a key event with a second line, compact cards
 *   in a dense spot of autumn 1989), periods with long names (one on the line, two brackets) and two real photos:
 *   the Mauerfall of boards6b.mjs (Bundesarchiv, CC BY-SA 3.0 DE) and Buzz Aldrin on the moon (NASA, public domain,
 *   400 × 403 WebP made from docs/redesign/runde6/bilder/mondlandung-aldrin.jpg). The events and periods are added
 *   one by one through the app's layout (boards6b.mjs chronology, model/chronoFrame.js layoutOps).
 * - "Referenz Projektplan": weeks from 2027-01-04, rows with long names, bars of one or two weeks with long names
 *   (cut), milestones with long names (one across all rows), dependencies as connectors.
 * - "Referenz Notizen und Formen": notes, shapes, a text, a note pad, a frame with a long title and a mind map, each
 *   with a long text that wraps or gets cut; notes in a frame.
 *
 * sizes: the stored box of a new event of each kind (eventSize + EV_ABOVE), with the picture of the drop (Aldrin)
 * where the kind has one: E125 (6) compares what each way of creating one stores. The E2E container sees only
 * dev/e2e, so refboards.json carries all of it: `node dev/e2e/fixtures/refboards.mjs --write` writes it anew,
 * dev/e2e/refboards.test.mjs keeps it equal. Every bug found later on such a board adds its case here or a rule to
 * dev/e2e/lib/layout.mjs (factory/CONTEXT.md, Known traps).
 */
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { chronology, mauerfallPicture, MAUERFALL_SRC } from './boards6b.mjs'
import { EV_ABOVE, EV_BELOW, eventSize } from '../../../src/model/chronoFrame.js'
import { IMAGE_CHUNK } from '../../../src/model/shapeImage.js'
import { TL_UNIT_W, dayOf, unitsAt } from '../../../src/model/timeline.js'
import { mindmapLayout } from '../../../src/model/mindmap.js'

const DIR = path.dirname(fileURLToPath(import.meta.url))

/** The source of the photo of Buzz Aldrin. */
export const ALDRIN_SRC = 'NASA, Apollo 11, AS11-40-5903, gemeinfrei'

/** @return {{img: string[], imgR: number}} the photo of Buzz Aldrin (400 × 403 WebP) in the pieces of data.img */
export function aldrinPicture() {
	const uri = 'data:image/webp;base64,' + fs.readFileSync(path.join(DIR, 'aldrin-ref.webp')).toString('base64')
	const img = []
	for (let i = 0; i < uri.length; i += IMAGE_CHUNK) img.push(uri.slice(i, i + IMAGE_CHUNK))
	return { img, imgR: 1008 }
}

const MAUERFALL = () => ({ evKind: 'image', ...mauerfallPicture(), src: MAUERFALL_SRC })
const MOON = () => ({ evKind: 'big', ...aldrinPicture(), src: ALDRIN_SRC })

/** "Referenz Chronik": [date, text, category, kind?]. */
export const CHRONICLE = Object.freeze([
	['1948-06-24', 'Beginn der Berlin-Blockade und der Luftbrücke der Westalliierten', 'P'],
	['1949-05-23', 'Grundgesetz', 'P', 'big'],
	['1949-09-15', 'Konrad Adenauer wird erster Bundeskanzler der Bundesrepublik', 'P', { evKind: 'point' }],
	['1953-06-17', 'Volksaufstand in der DDR', 'G'],
	['1957-03-25', 'Römische Verträge', 'P', { evKind: 'point' }],
	['1961-08-13', 'Mauerbau\nDie DDR riegelt die Sektorengrenze in Berlin ab, Familien werden über Nacht getrennt', 'P', { evKind: 'big' }],
	['1969-07-21', 'Mondlandung im Fernsehen', 'T', MOON()],
	['1972-09-05', 'Olympia-Attentat in München', 'G'],
	['1989-10-07', '40. Jahrestag der DDR', 'P'],
	['1989-10-09', 'Montagsdemonstration in Leipzig mit siebzigtausend Menschen', 'G'],
	['1989-10-18', 'Rücktritt Erich Honeckers', 'P'],
	['1989-11-04', 'Demonstration auf dem Alexanderplatz', 'G'],
	['1989-11-09', 'Mauerfall', 'P', MAUERFALL()],
	// (job 637, round 1) a picture event followed by two of its lane within days: "Lanes" stacks their texts in rows
	['1989-11-10', 'Öffnung weiterer Grenzübergänge in Berlin', 'P'],
	['1989-11-12', 'Grenzübergang Potsdamer Platz geöffnet', 'P'],
	['1990-09-12', 'Unterzeichnung des Zwei-plus-Vier-Vertrags in Moskau', 'P'],
	['1990-10-03', 'Tag der Deutschen Einheit', 'P', 'big'],
	['2002-01-01', 'Euro als Bargeld', 'G', { evKind: 'point' }],
	['2015-09-04', 'Grenzöffnung für Geflüchtete aus Ungarn', 'G'],
])

/** Its periods: [from, to, name, palette key, bracket?]. */
const CHRONICLE_PERIODS = [
	['1949-05-23', '1990-10-03', 'Bonner Republik', 'indigo', false],
	['1950', '1966', 'Wirtschaftswunder der jungen Bundesrepublik', 'salbei', true],
	['1947', '1991', 'Kalter Krieg zwischen Ost und West', 'grau', true],
]

const CATS = [
	{ id: 'pol', name: 'Politik', color: 'koralle' },
	{ id: 'ges', name: 'Gesellschaft und Alltag', color: 'salbei' },
	{ id: 'tec', name: 'Technik', color: 'indigo' },
]

/** Ids: 26 characters of Crockford's base32, the board's letter and a running number. */
function ids(letter) {
	let n = 0
	return () => '01KREF' + letter + String(++n).padStart(19, '0')
}
/** z keys in the order of creation. */
function zs() {
	let n = 0
	const B = '0123456789abcdefghijklmnopqrstuvwxyz'
	return () => {
		const k = n++
		return k < 36 ? 'i' + B[k] : 'j' + B[Math.floor((k - 36) / 36) % 36] + B[(k - 36) % 36]
	}
}
const out = (items) => ({ items, ops: items.map(({ id, t, ...p }) => ({ o: 'put', id, t, p })) })

/** @return {{items: object[], ops: object[], id: string}} "Referenz Chronik" (laid as the app lays it today) */
export function chronicle() {
	return chronology('Referenz Chronik', { start: '1945', unit: 'year', scale: 'even', v: 2, cats: CATS.map((c) => ({ ...c })) }, 96 + 72 * 80, CHRONICLE, CHRONICLE_PERIODS, 'A', null, true)
}

/** "Referenz Projektplan": rows, bars [name, row, first Monday, last Friday, progress?], milestones [name, row, day, allRows?]. */
export const PLAN = Object.freeze({
	tl: { start: '2027-01-04', unit: 'week', v: 2 },
	units: 10,
	rows: ['Konzeption und Anforderungsanalyse', 'Gestaltung', 'Entwicklung der Schnittstellen zum Warenwirtschaftssystem', 'Abnahme'],
	bars: [
		['Abstimmung mit dem Betriebsrat und der Datenschutzbeauftragten', 0, '2027-01-04', '2027-01-08', 100],
		['Anforderungen der Fachabteilungen sammeln', 0, '2027-01-11', '2027-01-22', 50],
		['Gestaltungsentwurf', 1, '2027-01-18', '2027-02-05'],
		['Barrierefreiheit prüfen', 1, '2027-02-08', '2027-02-12'],
		['Programmierung der Bestellübermittlung', 2, '2027-01-25', '2027-02-19'],
		['Lasttest', 3, '2027-02-22', '2027-02-26'],
	],
	milestones: [['Freigabe durch die Geschäftsführung', 1, '2027-02-05'], ['Inbetriebnahme im ganzen Unternehmen', 3, '2027-03-05', true]],
	deps: [['Gestaltungsentwurf', 'Programmierung der Bestellübermittlung'], ['Programmierung der Bestellübermittlung', 'Lasttest']],
})

/** @return {{items: object[], ops: object[], id: string}} "Referenz Projektplan" (head 176, axis 64, rows 80) */
export function projectPlan() {
	const id = ids('B')
	const z = zs()
	const fid = id()
	const tl = { ...PLAN.tl }
	const lanes = {}
	PLAN.rows.forEach((t, i) => { lanes['l0000000' + (i + 1)] = { o: 'i' + i, h: 80, t } })
	const xAt = (iso, frac = 0) => 176 + TL_UNIT_W * unitsAt(tl, dayOf(iso) + frac)
	const items = [{ id: fid, t: 'frame', x: 0, y: 0, w: 176 + PLAN.units * TL_UNIT_W, h: 64 + 80 * PLAN.rows.length, r: 0, z: z(), parent: null, data: { title: 'Referenz Projektplan', lanes, tl }, style: { fill: '#ffffff' } }]
	const byName = new Map()
	for (const [name, row, start, end, progress] of PLAN.bars) {
		const x = xAt(start)
		const it = { id: id(), t: 'shape', x, y: 64 + 80 * row + 16, w: xAt(end, 1) - x, h: 48, r: 0, z: z(), parent: fid, data: { kind: 'tlBar', text: name, ...(progress !== undefined ? { progress } : {}) }, style: {} }
		byName.set(name, it.id)
		items.push(it)
	}
	for (const [name, row, day, all] of PLAN.milestones) {
		const c = xAt(day, 0.5)
		items.push({ id: id(), t: 'shape', x: c - 11, y: 64 + 80 * row + 29, w: 22, h: 22, r: 0, z: z(), parent: fid, data: { kind: 'tlMilestone', text: name, ...(all ? { allRows: 'on' } : {}) }, style: {} })
	}
	for (const [a, b] of PLAN.deps) {
		items.push({ id: id(), t: 'connector', x: 0, y: 0, w: 0, h: 0, r: 0, z: z(), parent: null, data: { start: { item: byName.get(a) }, end: { item: byName.get(b) }, route: 'elbow' }, style: { stroke: '#1a1a1a', strokeWidth: 2, endCap: 'arrow' } })
	}
	return { ...out(items), id: fid }
}

/** The texts of "Referenz Notizen und Formen". */
export const NOTES = Object.freeze({
	frame: 'Rückblick auf die Einführung der elektronischen Arbeitszeiterfassung im Werk Süd',
	notes: [
		'Die Schichtleitungen wünschen sich eine Übersicht aller offenen Korrekturanträge auf einen Blick',
		'Kurz',
		'Donaudampfschifffahrtsgesellschaftskapitänsmütze',
		'Zu viele Klicks bis zur Freigabe; die Vertretungsregelung ist unklar, und Urlaubsanträge bleiben tagelang liegen, wenn die Teamleitung krank ist',
	],
	shapes: [
		['rect', 'Arbeitszeitkonto mit Gleitzeitrahmen und Kernarbeitszeit'],
		['ellipse', 'Rückfragen der Lohnbuchhaltung'],
		['diamond', 'Freigabe erteilt?'],
	],
	text: 'Nächste Schritte bis zur Betriebsversammlung im Frühjahr',
	pad: 'Ideensammlung der Auszubildenden aus allen Abteilungen',
	mind: ['Arbeitszeiterfassung', 'Erfassung am Terminal mit Mitarbeiterausweis', 'Mobile Erfassung im Außendienst', 'Auswertungen für die Personalabteilung und den Betriebsrat'],
})

/** @return {{items: object[], ops: object[], id: string}} "Referenz Notizen und Formen" (id: its frame) */
export function notesAndShapes() {
	const id = ids('C')
	const z = zs()
	const fid = id()
	const items = [{ id: fid, t: 'frame', x: 0, y: 0, w: 1320, h: 760, r: 0, z: z(), parent: null, data: { title: NOTES.frame }, style: { fill: '#ffffff' } }]
	NOTES.notes.forEach((text, i) => {
		items.push({ id: id(), t: 'sticky', x: 40 + 220 * i, y: 80, w: 200, h: 200, r: 0, z: z(), parent: fid, data: { text }, style: { fill: '#ffd6a5', fontSize: 24 } })
	})
	NOTES.shapes.forEach(([kind, text], i) => {
		items.push({ id: id(), t: 'shape', x: 40 + 260 * i, y: 330, w: 220, h: 120, r: 0, z: z(), parent: fid, data: { kind, text }, style: { fill: '#ffffff', stroke: '#1a1a1a', strokeWidth: 2 } })
	})
	items.push({ id: id(), t: 'text', x: 40, y: 500, w: 360, h: 31, r: 0, z: z(), parent: fid, data: { text: NOTES.text }, style: { fontSize: 24, color: '#1a1a1a', align: 'left' } })
	items.push({ id: id(), t: 'pad', x: 1080, y: 80, w: 200, h: 200, r: 0, z: z(), parent: fid, data: { title: NOTES.pad }, style: { fill: '#ffd6a5' } })
	// a mind map: the root and three children, laid out by the model's estimate (the scene lays it out anew)
	const keys = ['n0000root', 'n000kid01', 'n000kid02', 'n000kid03']
	const nodes = { b0: {} }
	const texts = { b0: {} }
	const bucket = (k) => 'b' + k[1]
	for (const k of keys) {
		nodes[bucket(k)] = nodes[bucket(k)] ?? {}
		texts[bucket(k)] = texts[bucket(k)] ?? {}
	}
	keys.forEach((k, i) => {
		nodes[bucket(k)][k] = i === 0 ? { o: 'i0' } : { o: 'i' + i, p: keys[0] }
		texts[bucket(k)][k] = NOTES.mind[i]
	})
	for (const b of Object.keys(nodes)) if (Object.keys(nodes[b]).length === 0) delete nodes[b]
	for (const b of Object.keys(texts)) if (Object.keys(texts[b]).length === 0) delete texts[b]
	const mm = { t: 'mindmap', data: { nodes, texts }, style: {} }
	const lay = mindmapLayout(mm)
	items.push({ id: id(), t: 'mindmap', x: 420, y: 480, w: Math.ceil(lay.w), h: Math.ceil(lay.h), r: 0, z: z(), parent: fid, data: mm.data, style: {} })
	return { ...out(items), id: fid }
}

/** The three boards, in the order E125 checks them; key: the short name of the screenshots. */
export const REF_BOARDS = Object.freeze([
	{ key: 'chronik', title: 'Referenz Chronik', build: chronicle },
	{ key: 'plan', title: 'Referenz Projektplan', build: projectPlan },
	{ key: 'notizen', title: 'Referenz Notizen und Formen', build: notesAndShapes },
])

/**
 * @return {Object<string, {w: number, h: number}>} the stored box of a new event of each kind (BoardSession.chronoCreate:
 *   eventSize + EV_ABOVE), a picture card and a key event with the photo of Buzz Aldrin
 */
export function eventSizes() {
	const pic = aldrinPicture()
	const box = (data) => {
		const s = eventSize(data)
		return { w: s.w, h: s.h + EV_ABOVE }
	}
	return {
		point: box({ evKind: 'point' }),
		card: box({}),
		image: box({ evKind: 'image', ...pic }),
		big: box({ evKind: 'big' }),
		bigPicture: box({ evKind: 'big', ...pic }),
	}
}

/** The snapshot the E2E scenario seeds (its container sees only dev/e2e): refboards.json. */
export const SNAPSHOT = path.join(DIR, 'refboards.json')

/** @return {{boards: Array<{key: string, title: string, id: string, ops: object[]}>, sizes: object, aldrin: string[]}} what
 *   refboards.json holds (aldrin: the photo of the drop in (6), in the pieces of data.img) */
export function snapshot() {
	return {
		boards: REF_BOARDS.map((b) => {
			const r = b.build()
			return { key: b.key, title: b.title, id: r.id, ops: r.ops }
		}),
		sizes: eventSizes(),
		// a card below the line starts EV_BELOW under it: its box is this much lower than one above
		belowLess: EV_ABOVE - EV_BELOW,
		aldrin: aldrinPicture().img,
	}
}

// node dev/e2e/fixtures/refboards.mjs --write: writes refboards.json anew (dev/e2e/refboards.test.mjs compares)
if (process.argv[1] === fileURLToPath(import.meta.url) && process.argv.includes('--write')) {
	fs.writeFileSync(SNAPSHOT, JSON.stringify(snapshot(), null, '\t') + '\n')
}
