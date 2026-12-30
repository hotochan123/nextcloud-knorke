/**
 * SPDX-FileCopyrightText: 2026 hotochan123
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
/*
 * Factory job 635, export with uncut texts: the renderer with real Konva (a
 * canvas that draws nothing, every character 5 wide):
 * - AK1 the count: a note, a shape, a pad's title, a frame's title, an
 *   event of a chronology and a bar of a project plan with a text cut count
 *   once each; the same items with short texts not at all
 * - AK2 notes and shapes grow downwards at their width, place and font size,
 *   a pad as much as its title needs, a frame's tab upwards; the SVG drawn
 *   uncut has no "…"
 * - AK3 a chronology with long titles and two periods with long names side
 *   by side: in the export's own model no two cards and no two labels of
 *   periods meet, the frame grows; a plan's short bar with a long name and
 *   the bar right after it take two lanes, the row grows
 * - AK4 the live model is the same before and after
 */
import { test, afterEach } from 'node:test'
import assert from 'node:assert/strict'
import Konva from 'konva/lib/Core'
import { Text } from 'konva/lib/shapes/Text'
import 'konva/lib/shapes/Rect'
import 'konva/lib/shapes/Line'
import { SceneManager } from '../../../src/scene/SceneManager.js'
import { SceneModel } from '../../../src/model/SceneModel.js'
import { cutTexts, exportTextsChoice, isCutText, naturalHeight, uncutText } from '../../../src/scene/exportUncut.js'
import { periodPlaces } from '../../../src/model/chronoFrame.js'
import { planViews } from '../../../src/model/planView.js'
import { installDom } from './fakeDom.mjs'

const LONG = 'Böhmisch-Pfälzischer Krieg und Schwedisch-Französischer Krieg mit sehr vielen Wörtern, die nicht passen. '.repeat(6).trim()
const id = (p, i) => '01JUC' + p + String(i).padStart(20, '0')
const note = (i, text, o = {}) => ({ id: id('N', i), t: 'sticky', x: 300 * i, y: 0, w: 200, h: 200, r: 0, z: 'n' + i, parent: null, data: { text }, style: { fill: '#faea89' }, ...o })
const rect = (i, text) => ({ id: id('S', i), t: 'shape', x: 300 * i, y: 400, w: 160, h: 80, r: 0, z: 's' + i, parent: null, data: { kind: 'rect', text }, style: {} })
const pad = (i, title) => ({ id: id('P', i), t: 'pad', x: 300 * i, y: 700, w: 200, h: 200, r: 0, z: 'p' + i, parent: null, data: { title }, style: { fill: '#faea89' } })
const frame = (i, title) => ({ id: id('F', i), t: 'frame', x: 300 * i, y: 1000, w: 200, h: 150, r: 0, z: 'f' + i, parent: null, data: { title }, style: { fill: '#ffffff' } })

const CH = '01JUCCH000000000000000000F'
const chrono = () => ({ id: CH, t: 'frame', x: 0, y: 2000, w: 960, h: 420, r: 0, z: 'c0', parent: null, data: { title: 'Dreißigjähriger Krieg', ch: { start: '1616', unit: 'year', scale: 'even', v: 2 } }, style: { fill: '#ffffff' } })
const ev = (i, at, text, evKind = 'card') => ({ id: id('E', i), t: 'shape', x: 0, y: 0, w: 184, h: 126, r: 0, z: 'e' + i, parent: CH, data: { kind: 'chEvent', at, side: 'above', text, evKind }, style: {} })
const per = (i, from, to, text) => ({ id: id('R', i), t: 'shape', x: 0, y: 0, w: 100, h: 20, r: 0, z: 'r' + i, parent: CH, data: { kind: 'chPeriod', from, to, text }, style: { fill: '#b3e8b3' } })

const PL = '01JUCPL000000000000000000F'
const L = (i) => 'l0000000' + i
const plan = () => ({
	id: PL, t: 'frame', x: 0, y: 3000, w: 176 + 16 * 80, h: 64 + 160, r: 0, z: 'q0', parent: null,
	data: { title: 'Plan', lanes: { [L(1)]: { o: 'i0', h: 80, t: 'Konzept' }, [L(2)]: { o: 'i1', h: 80, t: 'Design' } }, tl: { start: '2027-01-04', unit: 'week', v: 2 } },
	style: { fill: '#ffffff' },
})
// row 1 (y 64 … 144 in the plan): a bar of one week with a long name, the next bar right after it
const bar = (i, x, w, text) => ({ id: id('B', i), t: 'shape', x, y: 64 + 16, w, h: 48, r: 0, z: 'b' + i, parent: PL, data: { kind: 'tlBar', text }, style: {} })

/** @return {object} a 2D context that draws nothing, 5 per character */
function nullContext() {
	return new Proxy({}, {
		get(t, name) {
			if (name in t) return t[name]
			if (name === 'measureText') return (s) => ({ width: String(s).length * 5, fontBoundingBoxAscent: 8, fontBoundingBoxDescent: 2 })
			if (name === 'getImageData') return (x, y, w, h) => ({ data: new Uint8ClampedArray(Math.max(0, w * h * 4)) })
			if (name === 'getTransform') return () => ({ a: 1, b: 0, c: 0, d: 1, e: 0, f: 0 })
			if (typeof name === 'string' && name.startsWith('create')) return () => ({ addColorStop() {} })
			return () => {}
		},
		set(t, name, v) {
			t[name] = v
			return true
		},
	})
}

let dom = null
let scene = null
let model = null
const browser = Konva.isBrowser
const savedStyle = Object.getOwnPropertyDescriptor(globalThis, 'getComputedStyle')
afterEach(() => {
	scene?.destroy()
	scene = null
	dom?.restore()
	dom = null
	Konva.isBrowser = browser
	if (savedStyle) Object.defineProperty(globalThis, 'getComputedStyle', savedStyle)
	else delete globalThis.getComputedStyle
})

function mount(items) {
	dom = installDom()
	Konva.isBrowser = true
	globalThis.window.document = dom.doc
	dom.doc.addEventListener = () => {}
	dom.doc.removeEventListener = () => {}
	Object.defineProperty(globalThis, 'getComputedStyle', { value: () => ({ getPropertyValue: () => '' }), configurable: true, writable: true })
	const create = dom.doc.createElement.bind(dom.doc)
	dom.doc.createElement = (tag) => {
		const el = create(tag)
		el.removeChild = (c) => {
			c.remove()
			return c
		}
		if (String(tag).toLowerCase() === 'canvas') {
			const ctx = nullContext()
			el.getContext = () => ctx
		}
		return el
	}
	const container = dom.doc.createElement('div')
	container.clientWidth = 1600
	container.clientHeight = 800
	dom.doc.body.appendChild(container)
	model = new SceneModel()
	model.load(items)
	scene = new SceneManager(container, model, {})
	scene.mount()
	scene.setCamera({ x: 0, y: 0, scale: 1 })
	for (let i = 0; i < 3; i++) dom.frame()
	return scene
}

const ids = () => model.sortByOrder([...model.ids()])
const live = () => JSON.stringify([...model.ids()].sort().map((k) => model.stored(k)))
const overlap = (a, b) => a.x < b.x + b.w - 0.5 && b.x < a.x + a.w - 0.5 && a.y < b.y + b.h - 0.5 && b.y < a.y + a.h - 0.5

test('exportUncut.js: a Konva.Text cut by its box or its width is cut; one that fits is not; uncutText draws it whole', () => {
	mount([])
	const long = new Text({ text: LONG, width: 100, height: 40, wrap: 'word', ellipsis: true, fontSize: 10 })
	assert.equal(isCutText(long), true)
	const one = new Text({ text: 'Ein langer Titel', width: 40, wrap: 'none', ellipsis: true, fontSize: 10 })
	assert.equal(isCutText(one), true)
	const fits = new Text({ text: 'Kurz', width: 100, height: 40, wrap: 'word', ellipsis: true, fontSize: 10 })
	assert.equal(isCutText(fits), false)
	fits.setAttr('uncut', true)
	long.setAttr('uncut', true)
	const g = new Konva.Group()
	g.add(fits, long, one)
	assert.deepEqual(cutTexts(g), [long], 'only the marked text that is cut')
	const a = uncutText({ uncut: true, Text }, { text: LONG, width: 100, height: 40, wrap: 'none', ellipsis: true, fontSize: 10 })
	assert.equal(a.ellipsis, false)
	assert.equal(a.wrap, 'word')
	assert.equal(a.height, Math.ceil(naturalHeight(Text, a)))
	assert.ok(a.height > 40)
	assert.equal(isCutText(new Text(a)), false)
	assert.deepEqual(uncutText({ Text }, { text: 'x', height: 5 }), { text: 'x', height: 5, uncut: true }, 'without ctx.uncut as given')
	assert.equal(exportTextsChoice('uncut'), 'uncut')
	assert.equal(exportTextsChoice('x'), 'seen')
	assert.equal(exportTextsChoice(null), 'seen')
})

test('AK1: the count: one each of note, shape, pad, frame, event and bar with a text cut; short texts count none', () => {
	const items = [
		note(1, LONG), note(2, 'Kurz'), rect(1, LONG), rect(2, 'OK'), pad(1, LONG), pad(2, 'Ideen'), frame(1, LONG), frame(2, 'Ziele'),
		chrono(), ev(1, '1618', LONG), ev(2, '1630', 'Prag'),
		plan(), bar(1, 176 + 80, 80, 'Ein sehr langer Name eines kurzen Balkens im Plan'), bar(2, 176 + 4 * 80, 240, 'Bau'),
	]
	mount(items)
	const all = ids()
	assert.equal(scene.exportCuts(all), 6)
	const cut = scene.renderer.exportCuts(all)
	assert.deepEqual([...cut].sort(), [note(1).id, rect(1).id, pad(1).id, frame(1).id, ev(1).id, bar(1).id].sort())
	assert.equal(scene.exportCuts([note(2).id, rect(2).id, pad(2).id, frame(2).id]), 0)
})

test('AK2 + AK4: notes and shapes grow downwards at width, place and font size; pad and frame grow by their titles; no "…" in the SVG; the live model stays', async () => {
	const items = [note(1, LONG), rect(1, LONG), pad(1, LONG), frame(1, LONG), note(2, 'Kurz')]
	mount(items)
	const before = live()
	const all = ids()
	const u = scene.exportUncut(all)
	assert.equal(u.cut, 4)
	const m = u.model
	for (const it of [note(1, LONG), rect(1, LONG)]) {
		const g = m.get(it.id)
		assert.deepEqual([g.x, g.y, g.w], [it.x, it.y, it.w], 'place and width stay')
		assert.ok(g.h > it.h, 'higher')
		assert.ok(Number.isInteger(g.h))
		assert.ok(Number.isInteger(g.style.fontSize), 'the font size as drawn is kept')
	}
	assert.equal(m.get(note(2).id).h, 200, 'a note that fits stays')
	assert.equal(m.get(pad(1).id).h, 200, 'a pad grows in its node, not in the model')
	assert.equal(live(), before, 'AK4: the live model is the same')
	// the uncut nodes cover more than the model's boxes: the pad below, the frame's tab above
	const padRect = u.rects.find((r) => r.x === pad(1).x && r.h > 200)
	assert.ok(padRect, 'the pad grown downwards')
	assert.ok(u.rects.some((r) => r.y < frame(1).y - 40), 'the frame title above its usual tab')
	await scene.renderer.renderVector({ ids: all, frame: { x: -50, y: -200, w: 1400, h: 1600 }, plan: null, format: 'svg', model: m, uncut: true }).then(async (out) => {
		const svg = await out.blob.text()
		assert.ok(!svg.includes('…'), 'no text cut')
		assert.ok(svg.includes('Böhmisch'), 'the texts are there')
	})
	assert.equal(live(), before)
	// the smallest height: at it nothing is cut, one less cuts the text again
	const g = structuredClone(m.get(note(1).id))
	scene.destroy()
	dom.restore()
	mount([g])
	assert.equal(scene.exportCuts([g.id]), 0)
	scene.destroy()
	dom.restore()
	mount([{ ...g, h: g.h - 1 }])
	assert.equal(scene.exportCuts([g.id]), 1)
})

/** (Job 774) The boxes of two items' rects [x0, y0, x1, y1] meet. */
const meet = (a, b) => a[0] < b[2] - 0.5 && b[0] < a[2] - 0.5 && a[1] < b[3] - 0.5 && b[1] < a[3] - 0.5

/**
 * @param {object} u exportUncut's result
 * @return {Promise<string>} the SVG of every item drawn uncut from its model
 */
async function uncutSvg(u) {
	const out = await scene.renderer.renderVector({ ids: ids(), frame: { x: -500, y: -500, w: 5000, h: 5000 }, plan: null, format: 'svg', model: u.model, uncut: true })
	return out.blob.text()
}

test('AK3: a chronology with long titles and two long period names side by side: no cards meet, no labels share a level where they meet, the frame grows', async () => {
	const items = [
		chrono(), ev(1, '1618', LONG), ev(2, '1620', LONG + ' zwei'), ev(3, '1625', 'Dänischer Krieg ' + LONG, 'point'), ev(4, '1630', LONG, 'big'),
		per(1, '1618', '1623', 'Böhmisch-Pfälzischer Krieg mit langer Beschreibung'), per(2, '1624', '1629', 'Dänisch-Niedersächsischer Krieg mit langer Beschreibung'),
	]
	mount(items)
	const before = live()
	const u = scene.exportUncut(ids())
	const m = u.model
	const evs = [1, 2, 3, 4].map((i) => m.get(id('E', i)))
	assert.ok(evs.some((e) => e.data.xH > 0), 'cards grow by their texts')
	const cards = evs.map((e) => ({ x: e.x, y: e.y, w: e.w, h: e.h }))
	for (let i = 0; i < cards.length; i++) {
		for (let j = i + 1; j < cards.length; j++) assert.ok(!overlap(cards[i], cards[j]), `events ${i + 1} and ${j + 1} do not meet`)
	}
	assert.ok(m.get(CH).h >= chrono().h, 'the frame is at least as high')
	const pers = [1, 2].map((i) => m.get(id('R', i)))
	assert.ok(pers.every((p) => p.data.xW > 0))
	assert.notEqual(pers[0].y, pers[1].y, 'the two long names on two levels')
	assert.equal(live(), before, 'AK4')
	assert.equal(model.get(id('E', 1)).data.xH, undefined, 'never in the live model')
	const svg = await uncutSvg(u)
	assert.ok(!svg.includes('…'), 'no text cut')
	assert.ok(svg.includes('Dänisch-Niedersächsischer Krieg mit langer Beschreibung · '), 'the whole name of a period with its dates')
})

test('AK3: periodPlaces with spans: two that meet by their labels take two levels; without spans by their dates', () => {
	const a = { id: 'a', from: '1618', to: '1623', x0: 0, x1: 300 }
	const b = { id: 'b', from: '1624', to: '1629', x0: 250, x1: 500 }
	assert.deepEqual([...periodPlaces([a, b]).places], [['a', 0], ['b', 1]])
	assert.deepEqual([...periodPlaces([a, { ...b, x0: 310 }]).places], [['a', 0], ['b', 0]])
	assert.equal(periodPlaces([{ id: 'a', from: '1618', to: '1623' }, { id: 'b', from: '1624', to: '1629' }]).levels, 1)
})

test('AK3: a plan: a short bar with a long name and the bar right after it take two lanes, the row grows, the plan too', async () => {
	const items = [plan(), bar(1, 176 + 80, 80, 'Ein sehr langer Name eines kurzen Balkens im Plan'), bar(2, 176 + 2 * 80, 240, 'Bau')]
	mount(items)
	const before = live()
	const u = scene.exportUncut(ids())
	const m = u.model
	const b1 = m.get(id('B', 1))
	const b2 = m.get(id('B', 2))
	assert.notEqual(b1.y, b2.y, 'two lanes')
	assert.ok(m.get(PL).h > plan().h, 'the plan grows')
	assert.ok(m.get(PL).data.lanes[L(1)].h > 80, 'its row grows')
	assert.equal(live(), before)
	const svg = await uncutSvg(u)
	assert.ok(!svg.includes('…'), 'no text cut')
	assert.ok(svg.includes('>Ein sehr langer Name eines kurzen Balkens im Plan<'), 'the whole name in one line')
})

test('(job 774) a plan: whole row names, no text past its edge, the diamond of an all-rows milestone clear of the texts, a dependency from right to left as on the canvas', async () => {
	// a connector's ends need real ULIDs (no U)
	const real = (x) => JSON.parse(JSON.stringify(x).replaceAll('01JUC', '01JVC'))
	const PLR = real(PL)
	const p = real(plan())
	p.w = 176 + 10 * 80
	p.data.lanes[L(1)].t = 'Gestaltung und Abstimmung mit allen Abteilungen und dem Betriebsrat'
	const at = (day) => 176 + 80 * day / 7
	const ms = (i, row, day, text, data = {}) => real({ id: id('M', i), t: 'shape', x: at(day + 0.5) - 11, y: 64 + 80 * row + 29, w: 22, h: 22, r: 0, z: 'm' + i, parent: PL, data: { kind: 'tlMilestone', text, ...data }, style: {} })
	const low = (b) => real({ ...b, y: b.y + 80 })
	const from = real(bar(1, at(14), at(33) - at(14), 'Gestaltungsentwurf'))
	const to = low(bar(2, at(21), at(47) - at(21), 'Programmierung der Bestellübermittlung für alle Standorte'))
	const last = low(bar(3, at(49), at(54) - at(49), 'Lasttest'))
	const free = ms(1, 0, 32, 'Freigabe durch die Geschäftsführung')
	const go = ms(2, 1, 60, 'Inbetriebnahme', { allRows: 'on' })
	const dep = { id: real(id('K', 1)), t: 'connector', x: 0, y: 0, w: 0, h: 0, r: 0, z: 'k1', parent: null, data: { start: { item: from.id }, end: { item: to.id }, route: 'elbow' }, style: {} }
	mount([p, from, to, last, free, go, dep])
	const seen = model.routeOf(dep.id).geom
	assert.deepEqual([seen.start.x, seen.end.x].map(Math.round), [from.x + from.w, to.x].map(Math.round), 'on the canvas from the right side to the left')
	assert.ok(scene.renderer.exportCuts([PLR]).has(PLR), 'a cut row name counts')
	const before = live()
	const u = scene.exportUncut(ids())
	const m = u.model
	const frameBox = m.abs(PLR)
	const v = planViews(m, PLR, { uncut: true })
	for (const l of v.labels) assert.ok(l.rect[2] <= frameBox.x + frameBox.w, 'inside the plan: ' + m.get(l.id).data.text)
	assert.equal((frameBox.w - 176) % 80, 0, 'whole units')
	const d = m.abs(go.id)
	for (const l of v.labels) if (l.id !== go.id) assert.ok(!meet([d.x, d.y, d.x + d.w, d.y + d.h], l.rect), 'the diamond on ' + m.get(l.id).data.text)
	const g = m.routeOf(dep.id).geom
	assert.ok(Math.abs(g.start.x - m.abs(from.id).x - from.w) < 0.5 && Math.abs(g.end.x - m.abs(to.id).x) < 0.5, 'the dependency at the same sides')
	assert.equal(v.connectors.get(dep.id)?.conflict, true, 'still the conflict with its sign')
	assert.equal(live(), before)
	const svg = await uncutSvg(u)
	assert.ok(!svg.includes('…'), 'no text cut')
	assert.ok(svg.includes('Betriebsrat'), 'the whole name of the row')
})

test('AK3 (round 1): only a note is cut; a plan and a chronology in the export are laid out uncut all the same', async () => {
	// as seen: the milestone's text left of it (the bar on its right), two periods only with their names (boxes as
	// layoutOps lays them, 80 per year)
	const ms = { id: id('M', 1), t: 'shape', x: 176 + 80 + 40 - 11, y: 64 + 29, w: 22, h: 22, r: 0, z: 'm1', parent: PL, data: { kind: 'tlMilestone', text: 'Abnahme' }, style: {} }
	const items = [
		note(9, LONG), plan(), bar(1, 176 + 2 * 80, 240, 'Bau'), ms,
		chrono(), { ...per(1, '1618', '1620', 'Böhmisch-Pfälzischer Krieg'), x: 208, y: 230, w: 160 }, { ...per(2, '1621', '1623', 'Dänisch-Niedersächsischer'), x: 448, y: 230, w: 160 },
		{ ...per(3, '1624', '1626', 'Schwedischer Krieg'), x: 688, y: 230, w: 160 },,
	]
	mount(items)
	const before = live()
	const all = ids()
	assert.deepEqual([...scene.renderer.exportCuts(all)], [note(9).id], 'only the note is cut as seen')
	const u = scene.exportUncut(all)
	const m = u.model
	const b = m.get(id('B', 1))
	const k = m.get(ms.id)
	assert.ok(k.y + k.h <= b.y || b.y + b.h <= k.y, 'the milestone, its text now right of it, in another lane than the bar')
	const pers = [1, 2, 3].map((i) => m.get(id('R', i)))
	assert.ok(pers.every((p) => p.data.xW > 0), 'every period gets the width of its whole label')
	assert.notEqual(pers[0].y, pers[1].y, 'the two whole labels that meet on two levels')
	assert.notEqual(pers[1].y, pers[2].y)
	assert.equal(live(), before, 'AK4')
	const svg = await uncutSvg(u)
	assert.ok(!svg.includes('…'))
	assert.ok(svg.includes('Dänisch-Niedersächsischer · 1621'), 'the whole label of a period')
})
