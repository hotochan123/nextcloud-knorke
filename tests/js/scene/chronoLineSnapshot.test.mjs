/**
 * SPDX-FileCopyrightText: 2026 hotochan123
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
/*
 * Factory job 601 (the chronology's line in a module of its own): a draw snapshot of buildChrono and applyChronoZoom,
 * taken before the move. For "Deutsche Geschichte" and "Herbst 1989" in each scale (even, lens, log) and at each zoom
 * step (cards 100 %, labels 50 %, overview 20 %): every node of the line's group and of its label group (class,
 * attributes, visibility) and what each sceneFunc draws on a recording canvas context.
 * - AK1 the 18 cases (and the line built without a view) equal chronoLineSnapshot.json
 * - AK2 the snapshot tells cases apart and sees a moved text
 * KNORKE_SNAPSHOT=write rewrites the file (only when the drawing is meant to change).
 */
import { test, describe, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, writeFileSync } from 'node:fs'
import { TODAY, autumn1989, germanHistory } from '../../../dev/e2e/fixtures/boards6b.mjs'
import { chronoViews } from '../../../src/model/chronoView.js'
import { dateLanguage, setDateLanguage, shownAt, zoomLevel } from '../../../src/model/timeFormat.js'
import { applyChronoZoom, buildChrono } from '../../../src/scene/nodes/frame.js'

const FILE = new URL('./chronoLineSnapshot.json', import.meta.url)

class Node {
	constructor(a = {}) {
		this.attrs = { ...a }
		this.kids = []
	}

	setAttrs(a) { Object.assign(this.attrs, a) }
	visible(v) { this.attrs.visible = v }
	strokeWidth(v) { this.attrs.strokeWidth = v }
	getAttr(k) { return this.attrs[k] }
	transformsEnabled() {}
	add(...k) { this.kids.push(...k) }
	destroy() {}
}
class Group extends Node {}
class Rect extends Node {}
class Text extends Node {}
class Shape extends Node {}
const ctx = { Group, Rect, Text, Shape }

/** Numbers to three decimals, nodes as a mark: a value the file can hold. */
function plain(v) {
	if (typeof v === 'number') return Number.isFinite(v) ? Math.round(v * 1000) / 1000 : String(v)
	if (v instanceof Node) return '<node>'
	if (Array.isArray(v)) return v.map(plain)
	if (v && typeof v === 'object') return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, plain(x)]))
	return v
}

/** What a sceneFunc calls on the canvas context, in its order: [method, ...arguments]. */
function drawn(shape) {
	const calls = []
	const c = new Proxy({}, { get: (_, name) => (...args) => { calls.push([String(name), ...plain(args)]) } })
	shape.attrs.sceneFunc(c, shape)
	return calls
}

/** A node with its children, depth first. */
function nodeOf(n) {
	const attrs = {}
	for (const [k, v] of Object.entries(n.attrs)) if (typeof v !== 'function') attrs[k] = plain(v)
	const o = { is: n.constructor.name, attrs }
	if (typeof n.attrs.sceneFunc === 'function') o.draws = drawn(n)
	if (n.kids.length > 0) o.kids = n.kids.map(nodeOf)
	return o
}

function modelOf(items) {
	const map = new Map(items.map((i) => [i.id, i]))
	return { items, has: (id) => map.has(id), get: (id) => map.get(id), childrenOf: (id) => items.filter((i) => i.parent === id).map((i) => i.id), abs: (id) => ({ ...map.get(id), r: 0 }) }
}

const BOARDS = { germanHistory, autumn1989 }
const SCALES = ['even', 'lens', 'log']
/** The zoom steps: the cards, the labels (between LABEL_STEP and CARD_STEP), the overview. */
const ZOOMS = { card: 1, label: 0.5, over: 0.2 }

/**
 * @param {string} name the board
 * @param {string} scale its scale
 * @param {number} zoom the camera scale
 * @param {boolean} [bare] without its view (bareChronoView)
 * @return {{group: object, labels: object, small: object[], out: object}} the line as built and zoomed
 */
function build(name, scale, zoom, bare = false) {
	const b = BOARDS[name]({ scale })
	const m = modelOf(b.items)
	const f = m.get(b.id)
	const view = bare ? null : chronoViews(m, b.id, { today: TODAY, lang: 'en' }).items.get(b.id)
	const small = []
	const out = {}
	const group = buildChrono(ctx, f, f.w, f.h, TODAY, small, view, out)
	// as the frame does (applySmall, then applyChronoZoom): level 0 at the card step, else the level of the scale
	const lod = zoom >= 1 ? 0 : zoomLevel(zoom)
	for (const t of small) t.visible(shownAt(lod, t.getAttr('fontSize')))
	applyChronoZoom({ lod, parts: { chronoOut: out } })
	return { group, labels: out.labels, small, out }
}

/** The snapshot of a built line. */
function shot({ group, labels, out }) {
	return { step: out.step, scale: plain(out.scale), marks: plain(out.marks), group: nodeOf(group), labels: nodeOf(labels) }
}

function allCases() {
	const cases = {}
	for (const name of Object.keys(BOARDS)) {
		for (const scale of SCALES) {
			for (const [step, zoom] of Object.entries(ZOOMS)) cases[`${name} ${scale} ${step}`] = shot(build(name, scale, zoom))
		}
	}
	cases['germanHistory even card, no view'] = shot(build('germanHistory', 'even', 1, true))
	return cases
}

/** Every node of a snapshot, depth first. */
function flat(n, list = []) {
	list.push(n)
	for (const k of n.kids ?? []) flat(k, list)
	return list
}

// the years of a logarithmic line are written in the language of the process (chrono.js yearsText without a
// language): English here, whatever LANG the tests run in
let lang
const NumberFormat = Intl.NumberFormat
before(() => {
	lang = dateLanguage()
	setDateLanguage('en')
	Intl.NumberFormat = function (l, o) { return new NumberFormat(l ?? 'en', o) }
})
after(() => {
	setDateLanguage(lang)
	Intl.NumberFormat = NumberFormat
})

describe('job 601 AK1: the line of a chronology draws as before the move', () => {
	test('2 boards × 3 scales × 3 zoom steps and the line without a view equal the snapshot', () => {
		const cases = JSON.parse(JSON.stringify(allCases()))
		assert.equal(Object.keys(cases).length, 19)
		if (process.env.KNORKE_SNAPSHOT === 'write') writeFileSync(FILE, '{\n' + Object.entries(cases).map(([k, v]) => JSON.stringify(k) + ': ' + JSON.stringify(v)).join(',\n') + '\n}\n')
		const kept = JSON.parse(readFileSync(FILE, 'utf8'))
		assert.deepEqual(Object.keys(cases), Object.keys(kept))
		for (const key of Object.keys(kept)) assert.deepEqual(cases[key], kept[key], key)
	})
})

describe('job 601 AK2: the snapshot sees what is drawn', () => {
	test('every case holds nodes, texts and canvas calls; the steps are those of the zoom', () => {
		for (const [key, c] of Object.entries(allCases())) {
			const nodes = [...flat(c.group), ...flat(c.labels)]
			assert.ok(nodes.length > 5, key)
			assert.ok(nodes.some((n) => n.is === 'Text' && n.attrs.text !== ''), key + ': texts')
			assert.ok(nodes.reduce((t, n) => t + (n.draws?.length ?? 0), 0) > 0, key + ': canvas calls')
			assert.equal(c.step, key.split(' ')[2].replace(',', ''), key)
		}
	})

	test('the parts at risk in a move are in it: future area, magnifiers, legend, today, overview', () => {
		const c = allCases()
		const names = (k) => flat(c[k].group).map((n) => n.attrs.name).filter(Boolean)
		assert.ok(names('germanHistory lens card').includes('knorke-lens'))
		assert.ok(names('germanHistory lens card').includes('knorke-lens-border'))
		assert.ok(names('germanHistory lens card').includes('knorke-lens-break'))
		const texts = (k) => flat(c[k].group).filter((n) => n.is === 'Text').map((n) => n.attrs.text)
		assert.ok(texts('germanHistory log card').includes('Future'), 'the future area of a logarithmic line')
		assert.ok(texts('germanHistory even card').length >= 2, 'the legend of the categories')
		const zoom = (k) => flat(c[k].labels).find((n) => n.attrs.name === 'knorke-ch-zoom').draws
		assert.equal(zoom('autumn1989 even card').length, 0, 'nothing of the zoom part at the card step')
		assert.ok(zoom('autumn1989 even label').some((d) => d[0] === 'fillText'), 'the axis in screen size')
		assert.ok(zoom('autumn1989 even over').length > zoom('autumn1989 even label').length, 'the overview draws more than the axis')
		const back = flat(c['autumn1989 lens over'].group).find((n) => n.attrs.name === 'knorke-ch-zoom-back').draws
		assert.ok(back.some((d) => d[0] === 'setLineDash'), 'the magnifiers\' borders below CARD_STEP')
	})

	test('two cases differ, and a text moved by 1 changes the snapshot', () => {
		const a = build('autumn1989', 'even', 1)
		const before = JSON.stringify(shot(a))
		assert.notEqual(before, JSON.stringify(shot(build('autumn1989', 'lens', 1))))
		assert.notEqual(before, JSON.stringify(shot(build('autumn1989', 'even', 0.5))))
		const text = a.small.find((n) => n instanceof Text) ?? a.group.kids.find((n) => n instanceof Text)
		text.attrs.x += 1
		assert.notEqual(JSON.stringify(shot(a)), before)
	})
})
