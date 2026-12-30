/**
 * SPDX-FileCopyrightText: 2026 hotochan123
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
/*
 * The three test boards of design round 6b (factory job 545, step 0 of
 * docs/redesign/runde6b/UEBERGABE-implementierung-6b.md; data: UEBERGABE-6b.md §4):
 *
 * - "Deutsche Geschichte seit 1945": a year line from 1945 (version 2), four
 *   categories, the Bonner Republik on the line, Wirtschaftswunder and Kalter
 *   Krieg as brackets, 40 events (two key events, Mauerfall a picture card with
 *   the photo of the Bundesarchiv and its source)
 * - "Herbst 1989": a month line from September 1989, Egon Krenz Generalsekretär
 *   on the line, 16 events (Mauerfall a key event)
 * - "Website-Relaunch": a project plan of weeks from 2027-01-04 (version 2),
 *   rows Konzept, Design, Entwicklung, Test, Launch, seven bars, two milestones
 *   (Go-live across all rows), the dependencies Visuelles Design → Frontend-Umsetzung
 *   → Nutzertests as connectors
 *
 * Each board comes back as the put ops of a seed (lib/harness.mjs seedOps) and
 * as its items. The events and periods are added one by one through the app's
 * own layout (model/chronoFrame.js layoutOps, "above first, else below"), as a
 * person adding them would place them; no box is set by hand. No browser, no
 * stack: unit tests use the same boards (tests/js/scene/chrono6b.test.mjs). The
 * E2E container sees only dev/e2e: its scenario seeds boards6b.json, written
 * by `node dev/e2e/fixtures/boards6b.mjs --write` (a unit test keeps it equal).
 */
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { layoutOps, eventSize, BRACKET_H } from '../../../src/model/chronoFrame.js'
import { applyPatch } from '../../../src/model/paths.js'
import { IMAGE_CHUNK } from '../../../src/model/shapeImage.js'
import { PALETTE } from '../../../src/model/tokens.js'
import { TL_UNIT_W, dayOf, unitsAt } from '../../../src/model/timeline.js'

const DIR = path.dirname(fileURLToPath(import.meta.url))
/** The day the layout counts as today (only a logarithmic line reads it). */
export const TODAY = '2026-12-07'

/** The categories of §4 (both chronologies). */
export const CATS = Object.freeze([
	{ id: 'pol', name: 'Politik', color: 'koralle' },
	{ id: 'ges', name: 'Gesellschaft', color: 'salbei' },
	{ id: 'tec', name: 'Technik', color: 'indigo' },
	{ id: 'kul', name: 'Kultur', color: 'orange' },
])
const CAT = { P: 'pol', G: 'ges', T: 'tec', K: 'kul' }

/** The source of the photo of the Mauerfall (it stays visible, §2 of the handover). */
export const MAUERFALL_SRC = 'Bundesarchiv, Bild 183-1989-1110-018, Foto: Klaus Oberst, CC BY-SA 3.0 DE, via Wikimedia Commons'

/** "Deutsche Geschichte seit 1945": [date, title, category, kind?]. */
export const GERMAN_HISTORY = Object.freeze([
	['1945-05-08', 'Kriegsende', 'P'], ['1948-06-20', 'Währungsreform', 'P'], ['1948-06-24', 'Berlin-Blockade beginnt', 'P'],
	['1949-05-23', 'Grundgesetz', 'P', 'big'], ['1949-10-07', 'Gründung der DDR', 'P'], ['1954-07-04', 'Wunder von Bern', 'K'],
	['1955-08-05', 'VW Käfer Nr. 1 000 000', 'G'], ['1957-03-25', 'Römische Verträge', 'P'],
	['1961-08-13', 'Mauerbau', 'P'], ['1962-10-26', 'Spiegel-Affäre', 'P'], ['1963-06-26', 'Kennedy in Berlin', 'P'],
	['1967-08-25', 'Farbfernsehen startet', 'T'], ['1968-04-11', 'Attentat auf Dutschke', 'G'], ['1969-07-21', 'Mondlandung im Fernsehen', 'T'],
	['1970-12-07', 'Kniefall von Warschau', 'P'], ['1972-09-05', 'Olympia-Attentat München', 'G'],
	['1974-07-07', 'Weltmeister 1974', 'K'], ['1977-10-18', 'Deutscher Herbst', 'P'], ['1983-03-06', 'Grüne im Bundestag', 'P'],
	['1986-04-26', 'Tschernobyl', 'T'],
	['1989-05-02', 'Ungarn öffnet die Grenze', 'P'], ['1989-08-19', 'Paneuropäisches Picknick', 'P'], ['1989-10-09', 'Montagsdemo Leipzig', 'G'],
	['1989-11-04', 'Alexanderplatz-Demo', 'G'], ['1989-11-09', 'Mauerfall', 'P', 'image'], ['1989-12-22', 'Brandenburger Tor offen', 'P'],
	['1990-03-18', 'Volkskammerwahl', 'P'], ['1990-07-01', 'Währungsunion', 'P'], ['1990-07-08', 'Weltmeister 1990', 'K'],
	['1990-09-12', 'Zwei-plus-Vier-Vertrag', 'P'], ['1990-10-03', 'Deutsche Einheit', 'P', 'big'], ['1991-06-20', 'Hauptstadtbeschluss', 'P'],
	['1999-01-01', 'Euro als Buchgeld', 'G'], ['2002-01-01', 'Euro als Bargeld', 'G'], ['2005-11-22', 'Erste Bundeskanzlerin', 'P'],
	['2006-06-09', 'Sommermärchen', 'K'], ['2011-03-11', 'Atomausstieg beschlossen', 'T'], ['2014-07-13', 'Weltmeister 2014', 'K'],
	['2015-09-04', 'Grenzöffnung für Geflüchtete', 'G'], ['2020-03-22', 'Erster Lockdown', 'G'],
])

/** "Herbst 1989". */
export const AUTUMN_1989 = Object.freeze([
	['1989-09-04', 'Erste Montagsdemo', 'G'], ['1989-09-30', 'Genscher in Prag', 'P'],
	['1989-10-07', '40 Jahre DDR', 'P'], ['1989-10-09', 'Leipzig: 70 000', 'G'], ['1989-10-16', 'Leipzig: 120 000', 'G'], ['1989-10-18', 'Honecker tritt zurück', 'P'],
	['1989-11-04', 'Alexanderplatz', 'G'], ['1989-11-07', 'Regierung tritt zurück', 'P'], ['1989-11-08', 'Politbüro tritt zurück', 'P'],
	['1989-11-09', 'Mauerfall', 'P', 'big'], ['1989-11-10', 'Kohl in Berlin', 'P'], ['1989-11-13', 'Modrow Ministerpräsident', 'P'],
	['1989-11-28', 'Zehn-Punkte-Programm', 'P'],
	['1989-12-01', 'Führungsanspruch gestrichen', 'P'], ['1989-12-07', 'Runder Tisch', 'P'], ['1989-12-22', 'Brandenburger Tor', 'G'],
])

/** The periods: [from, to, name, palette key, bracket?]. */
const GERMAN_PERIODS = [['1949-05-23', '1990-10-03', 'Bonner Republik', 'indigo', false], ['1950', '1966', 'Wirtschaftswunder', 'salbei', true], ['1947', '1991', 'Kalter Krieg', 'grau', true]]
const AUTUMN_PERIODS = [['1989-10-18', '1989-12-03', 'Egon Krenz Generalsekretär', 'koralle', false]]

/**
 * @return {{img: string[], imgR: number}} the photo of the Mauerfall (400 × 254 WebP, made smaller from basis/bilder/)
 *   in the pieces of data.img
 */
export function mauerfallPicture() {
	const uri = 'data:image/webp;base64,' + fs.readFileSync(path.join(DIR, 'mauerfall-6b.webp')).toString('base64')
	const img = []
	for (let i = 0; i < uri.length; i += IMAGE_CHUNK) img.push(uri.slice(i, i + IMAGE_CHUNK))
	return { img, imgR: 635 }
}

/** Ids: 26 characters of Crockford's base32, the board's letter and a running number. */
function ids(letter) {
	let n = 0
	return () => '01KN6B' + letter + String(++n).padStart(19, '0')
}
/** z keys in the order of creation (as lib/harness.mjs nextZ). */
function zs() {
	let n = 0
	const B = '0123456789abcdefghijklmnopqrstuvwxyz'
	return () => {
		let k = n++
		if (k < 36) return 'i' + B[k]
		k -= 36
		return 'j' + B[Math.floor(k / 36) % 36] + B[k % 36]
	}
}

/** A model over plain items, enough for layoutOps (children relative to their frame). */
function modelOf(items) {
	return {
		has: (id) => items.some((i) => i.id === id),
		get: (id) => items.find((i) => i.id === id),
		childrenOf: (id) => items.filter((i) => i.parent === id).map((i) => i.id),
		abs: (id) => ({ ...items.find((i) => i.id === id), r: 0 }),
	}
}

/**
 * Adds an event or period to a chronology as the app does (BoardSession.chronoCreate): layoutOps places it.
 *
 * @param {object[]} items the board (changed in place)
 * @param {string} fid the chronology
 * @param {object} child {kind, at | from, to, data, style}
 * @param {Function} id ids
 * @param {Function} z z keys
 * @param {boolean} [widen] (job 569) an even line widens for its cards (false: as laid before job 569)
 */
function addChild(items, fid, child, id, z, widen = false) {
	const data = child.kind === 'chEvent' ? { ...child.data, kind: 'chEvent', at: child.at, side: 'auto' } : { ...child.data, kind: 'chPeriod', from: child.from, to: child.to }
	const size = child.kind === 'chEvent' ? { w: eventSize(data).w, h: eventSize(data).h + 64 } : { w: 160, h: BRACKET_H }
	const lay = layoutOps(modelOf(items), fid, { today: TODAY, add: { ...data, ...size }, widen })
	if (lay.error) throw new Error('layout ' + lay.error + ' for ' + JSON.stringify(child))
	for (const op of lay.ops) applyPatch(items.find((i) => i.id === op.id), op.p)
	const box = lay.added
	if (box.side) data.side = box.side
	else delete data.side
	items.push({ id: id(), t: 'shape', x: box.x, y: box.y, w: box.w, h: box.h, r: 0, z: z(), parent: fid, data, style: child.style ?? {} })
}

const tone = (key) => PALETTE.find((p) => p.key === key)

/**
 * @param {object[]} items the board
 * @return {{items: object[], ops: object[]}} its items and their put ops (frames first)
 */
function out(items) {
	const ops = items.map((it) => {
		const { id, t, ...p } = it
		return { o: 'put', id, t, p }
	})
	return { items, ops }
}

/**
 * @param {string} title the chronology's title
 * @param {object} ch its data.ch
 * @param {number} w its width at the start
 * @param {Array} events [date, title, category, kind?] (kind 'big', 'image' or, job 637, an object of more data)
 * @param {Array} periods [from, to, name, palette key, bracket?]
 * @param {string} letter of its ids
 * @param {Function} [newId] ids instead (a seed: lib/harness.mjs ulid)
 * @param {boolean} [widen] (job 569) laid by the app today (false: as before job 569, as existing boards are)
 * @return {{items: object[], ops: object[], id: string}}
 */
export function chronology(title, ch, w, events, periods, letter, newId, widen = false) {
	const id = newId ?? ids(letter)
	const z = zs()
	const fid = id()
	const items = [{ id: fid, t: 'frame', x: 0, y: 0, w, h: 420, r: 0, z: z(), parent: null, data: { title, ch }, style: { fill: '#ffffff' } }]
	for (const [from, to, name, key, bracket] of periods) {
		const t = tone(key)
		addChild(items, fid, { kind: 'chPeriod', from, to, data: { text: name, ...(bracket ? { display: 'bracket' } : {}) }, style: { fill: t.light, stroke: t.strong } }, id, z, widen)
	}
	for (const [at, text, cat, kind] of events) {
		const data = { text, cat: CAT[cat] }
		if (kind === 'big') data.evKind = 'big'
		if (kind === 'image') Object.assign(data, { evKind: 'image', ...mauerfallPicture(), src: MAUERFALL_SRC })
		// (job 637) the reference boards: any other data of the event (evKind, img, imgR, src) as given
		if (kind !== null && typeof kind === 'object') Object.assign(data, kind)
		addChild(items, fid, { kind: 'chEvent', at, data }, id, z, widen)
	}
	return { ...out(items), id: fid }
}

/**
 * @param {{id?: Function, scale?: string, widen?: boolean}} [o] id: ids for a seed (default fixed ones); scale (job 549): its scale;
 *   widen (job 569): laid as the app lays it today (default: as before job 569)
 * @return {{items: object[], ops: object[], id: string}} "Deutsche Geschichte seit 1945" */
export function germanHistory({ id = null, scale = 'even', widen = false } = {}) {
	return chronology('Deutsche Geschichte seit 1945', { start: '1945', unit: 'year', scale, v: 2, cats: CATS.map((c) => ({ ...c })) }, 96 + 77 * 80, GERMAN_HISTORY, GERMAN_PERIODS, 'A', id, widen)
}

/**
 * @param {{id?: Function, scale?: string, widen?: boolean}} [o] id: ids for a seed (default fixed ones); scale (job 549): its scale;
 *   widen (job 569): laid as the app lays it today (default: as before job 569)
 * @return {{items: object[], ops: object[], id: string}} "Herbst 1989" */
export function autumn1989({ id = null, scale = 'even', widen = false } = {}) {
	return chronology('Herbst 1989', { start: '1989-09-01', unit: 'month', scale, v: 2, cats: CATS.map((c) => ({ ...c })) }, 96 + 12 * 80, AUTUMN_1989, AUTUMN_PERIODS, 'B', id, widen)
}

/** The project plan: its rows, bars [name, row, first Monday, last Friday, progress?], milestones [name, row, day, allRows?]. */
export const PLAN = Object.freeze({
	tl: { start: '2027-01-04', unit: 'week', v: 2 },
	units: 12,
	rows: ['Konzept', 'Design', 'Entwicklung', 'Test', 'Launch'],
	bars: [
		['Anforderungen', 0, '2027-01-04', '2027-01-15', 100], ['Workshop Zielgruppen', 0, '2027-01-18', '2027-01-29', 60],
		['Wireframes', 1, '2027-01-25', '2027-02-05', 40], ['Visuelles Design', 1, '2027-02-08', '2027-02-19'],
		['Frontend-Umsetzung', 2, '2027-02-22', '2027-03-05'], ['Nutzertests', 3, '2027-03-08', '2027-03-19'],
		['Schulung Redaktion', 4, '2027-03-15', '2027-03-26'],
	],
	milestones: [['Design-Freigabe', 1, '2027-02-19'], ['Go-live', 4, '2027-03-25', true]],
	deps: [['Visuelles Design', 'Frontend-Umsetzung'], ['Frontend-Umsetzung', 'Nutzertests']],
})

/**
 * @param {{id?: Function}} [o] id: ids for a seed (default fixed ones)
 * @return {{items: object[], ops: object[], id: string}} "Website-Relaunch" (the Z1 grid: head 176, axis 64, rows 80) */
export function websiteRelaunch({ id: newId = null } = {}) {
	const id = newId ?? ids('C')
	const z = zs()
	const fid = id()
	const tl = { ...PLAN.tl }
	const lanes = {}
	PLAN.rows.forEach((t, i) => { lanes['l0000000' + (i + 1)] = { o: 'i' + i, h: 80, t } })
	const xAt = (iso, frac = 0) => 176 + TL_UNIT_W * unitsAt(tl, dayOf(iso) + frac)
	const items = [{ id: fid, t: 'frame', x: 0, y: 0, w: 176 + PLAN.units * TL_UNIT_W, h: 64 + 80 * PLAN.rows.length, r: 0, z: z(), parent: null, data: { title: 'Website-Relaunch', lanes, tl }, style: { fill: '#ffffff' } }]
	const byName = new Map()
	for (const [name, row, start, end, progress] of PLAN.bars) {
		const x = xAt(start)
		// a bar ends after its last day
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

/**
 * @return {Array<{title: string, build: Function}>} the three boards, in the order of §4
 */
export const BOARDS_6B = Object.freeze([
	{ title: 'Deutsche Geschichte seit 1945', build: germanHistory },
	{ title: 'Herbst 1989', build: autumn1989 },
	{ title: 'Website-Relaunch', build: websiteRelaunch },
])

/** The snapshot the E2E scenario seeds (its container sees only dev/e2e, not src/): boards6b.json. */
export const SNAPSHOT = path.join(DIR, 'boards6b.json')

/** @return {{boards: Array<{title: string, id: string, ops: object[]}>}} what boards6b.json holds */
export function snapshot() {
	return { boards: BOARDS_6B.map((b) => {
		const r = b.build()
		return { title: b.title, id: r.id, ops: r.ops }
	}) }
}

// node dev/e2e/fixtures/boards6b.mjs --write: writes boards6b.json anew (tests/js/scene/chrono6b.test.mjs compares)
if (process.argv[1] === fileURLToPath(import.meta.url) && process.argv.includes('--write')) {
	fs.writeFileSync(SNAPSHOT, JSON.stringify(snapshot(), null, '\t') + '\n')
}
