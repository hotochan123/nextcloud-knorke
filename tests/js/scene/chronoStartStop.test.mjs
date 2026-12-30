/**
 * SPDX-FileCopyrightText: 2026 hotochan123
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
/*
 * An event or period dragged left over the frame of its chronology stops at the first date of the line, as it stops at
 * the last one on the right (job 550): the badge names the start, the drop changes neither the start nor the width of
 * the line. Before, it took a date far before the line (on a logarithmic one up to 100 billion years back) and the line
 * grew to it.
 */
import { test, describe, afterEach, beforeEach, mock } from 'node:test'
import assert from 'node:assert/strict'
import { callsOf, setupScene } from './sceneHarness.mjs'
import { autumn1989, germanHistory, TODAY } from '../../../dev/e2e/fixtures/boards6b.mjs'
import { xOf, padOf, yearValue } from '../../../src/model/chrono.js'
import { clampStart, firstOn, layoutOps, snapEdges } from '../../../src/model/chronoFrame.js'
import { dragDates, lineStartOf, zoneRect } from '../../../src/model/chronoZone.js'
import { applyPatch } from '../../../src/model/paths.js'
import { dateLanguage, setDateLanguage } from '../../../src/model/timeFormat.js'

let h = null
let lang
beforeEach(() => {
	// the scene takes today from the clock: the day of the fixtures, or a logarithmic line shifts with the calendar
	mock.timers.enable({ apis: ['Date'], now: new Date(`${TODAY}T12:00:00`) })
	lang = dateLanguage()
	setDateLanguage('en')
})
afterEach(() => {
	h?.restore()
	h = null
	setDateLanguage(lang)
	mock.timers.reset()
})

/** A model over plain items, enough for layoutOps. */
const modelOf = (items) => ({
	has: (id) => items.some((i) => i.id === id),
	get: (id) => items.find((i) => i.id === id),
	childrenOf: (id) => items.filter((i) => i.parent === id).map((i) => i.id),
})

/**
 * A board of boards6b.mjs, its chronology at (3000, 300), laid out on one scale; only: the one child it keeps (others
 * may lie on top of it). A logarithmic line is as wide as a new one (8 decades).
 */
function open(make, scale, only = null) {
	const b = make({ scale })
	const items = structuredClone(b.items).filter((i) => only === null || i.id === b.id || i.data?.text === only)
	Object.assign(items.find((i) => i.id === b.id), { x: 3000, y: 300, ...(scale === 'log' ? { w: 2 * 48 + 8 * 128 } : {}) })
	for (const op of layoutOps(modelOf(items), b.id, { today: TODAY }).ops) applyPatch(items.find((i) => i.id === op.id), op.p)
	h = setupScene(items)
	h.frame()
	return b.id
}
const byText = (text) => [...h.model.ids()].map((id) => h.model.get(id)).find((i) => i.data?.text === text)

describe('a drag left over the frame stops at the start of the line', () => {
	for (const [name, make, event, period] of [['Herbst 1989', autumn1989, 'Brandenburger Tor', 'Egon Krenz Generalsekretär'], ['Deutsche Geschichte', germanHistory, 'Mauerbau', 'Wirtschaftswunder']]) {
		for (const scale of ['even', 'lens', 'log']) {
			for (const text of [event, period]) {
				test(`${name}, ${scale}: "${text}"`, () => {
					const F = open(make, scale, scale === 'log' || text === period ? text : null)
					const c = byText(text)
					const a0 = h.model.abs(c.id)
					const S = lineStartOf(h.model, F, TODAY)
					const x = c.data.kind === 'chEvent' ? a0.x + a0.w / 2 : a0.x + Math.min(20, a0.w / 2)
					const y = c.data.kind === 'chEvent' ? (c.data.side === 'below' ? a0.y + a0.h - 20 : a0.y + 20) : a0.y + 1
					h.pointer('pointerdown', x, y)
					h.pointer('pointermove', x - 10, y)
					h.pointer('pointermove', S.a.x - 900, y)
					h.frame()
					assert.match(h.scene.stats().timeBadge ?? '', /^Start of line · /)
					h.pointer('pointerup', S.a.x - 900, y)
					const i = h.intents('move').at(-1)
					assert.deepEqual(i.ids, [c.id])
					const o = i.origin.get(c.id)
					// the drop: the first date, the line as it was
					const d = clampStart(S.ch, S.a.w, dragDates(h.model, c, o, i.dx, TODAY), S.first, TODAY).dates
					assert.equal(d.at ?? d.from, S.first)
					const px = xOf(S.ch, S.first, S.a.w, TODAY)
					assert.ok(px >= padOf(S.ch) - 1e-6 && px < padOf(S.ch) + 16, `the point at the line's left end (${px})`)
					const r = layoutOps(h.model, F, { today: TODAY, dates: new Map([[c.id, d]]), origin: new Map([[c.id, { x: o.x, y: o.y, parent: F }]]) })
					assert.equal(r.shift, 0, 'the line does not grow to the left')
				})
			}
		}
	}

	test('the left handle of a period stops there too; inside the line nothing changes', () => {
		const F = open(autumn1989, 'even')
		const p = byText('Egon Krenz Generalsekretär')
		const a = h.model.abs(p.id)
		const S = lineStartOf(h.model, F, TODAY)
		assert.equal(S.first, '1989-09-01')
		const e = snapEdges(h.model, p, { x: S.a.x - 500, w: a.x + a.w - S.a.x + 500 }, { left: true, right: false }, TODAY)
		assert.deepEqual([e.from, e.to], ['1989-09-01', p.data.to])
		assert.deepEqual(clampStart(S.ch, S.a.w, { at: '1989-09-02' }, S.first, TODAY), { dates: { at: '1989-09-02' }, stopped: false })
	})

	test('firstOn of a logarithmic line never lies left of its end', () => {
		for (let W = 400; W < 2600; W += 7) {
			const ch = { start: '2026', unit: 'year', scale: 'log', v: 2 }
			const first = firstOn(ch, W, TODAY)
			assert.ok(xOf(ch, first, W, TODAY) >= padOf(ch), `${W}: ${first} (${yearValue(first)})`)
		}
	})
})

/** Drags one child of an open board until it stops at the start of the line. */
function dragToStart(F, text, dy = 0) {
	const c = byText(text)
	const a0 = h.model.abs(c.id)
	const x = c.data.kind === 'chEvent' ? a0.x + a0.w / 2 : a0.x + Math.min(20, a0.w / 2)
	const y = c.data.kind === 'chEvent' ? (c.data.side === 'below' ? a0.y + a0.h - 20 : a0.y + 20) : a0.y + 1
	h.pointer('pointerdown', x, y)
	h.pointer('pointermove', x - 10, y)
	h.pointer('pointermove', h.model.abs(F).x - 900, y + dy)
	h.frame()
	return { c, y }
}
const zonesShown = () => callsOf('setPlanZones').at(-1)?.[0] ?? null

describe('job 627: the zone "Extend line" left of the frame', () => {
	for (const [make, event, period] of [[autumn1989, 'Brandenburger Tor', 'Egon Krenz Generalsekretär'], [germanHistory, 'Mauerbau', 'Wirtschaftswunder']]) {
		for (const scale of ['even', 'lens', 'log']) {
			for (const text of [event, period]) {
				test(`AK1 ${scale}: "${text}" stops, the zone shows; on it hot, the release gives chronoZone`, () => {
					const F = open(make, scale, scale === 'log' || text === period ? text : null)
					const { c, y } = dragToStart(F, text)
					const f = h.model.abs(F)
					const z = h.scene.stats().chronoZone
					assert.deepEqual([z.side, z.hot, z.rect], ['start', false, zoneRect(f, 1, 'start')])
					assert.deepEqual(zonesShown().zones.map((r) => [r.side, r.label, r.hot, r.upright]), [['start', 'Extend line', false, true]])
					// 1 px beside it: the stop at the start
					h.pointer('pointermove', f.x - 11, y)
					h.frame()
					assert.equal(h.scene.stats().chronoZone.hot, false)
					// (the event itself may already lie on the first year, not stopped)
					assert.match(h.scene.stats().timeBadge, /^(Start of line · .*|1945)$/)
					h.pointer('pointermove', f.x - 40, y)
					h.frame()
					assert.equal(h.scene.stats().chronoZone.hot, true)
					assert.match(h.scene.stats().timeBadge, scale === 'log' ? /^Release: line \+[\d,.]+[KMB]? years$/ : /^Release: line \+1 (month|year)$/)
					h.pointer('pointerup', f.x - 40, y)
					assert.equal(h.intents('move').length, 0)
					const i = h.intents('chronoZone').at(-1)
					assert.deepEqual([i.id, i.chrono, i.side, i.origin.parent], [c.id, F, 'start', F])
					assert.equal(zonesShown(), null)
				})
			}
		}
	}

	test('AK1 beside it released: a move; Esc: nothing, the event back where it was', () => {
		const F = open(autumn1989, 'even')
		const x0 = h.model.abs(byText('Brandenburger Tor').id).x
		let { y } = dragToStart(F, 'Brandenburger Tor')
		h.key('Escape')
		h.frame()
		assert.deepEqual([h.intents('move').length, h.intents('chronoZone').length, zonesShown()], [0, 0, null])
		assert.equal(h.model.abs(byText('Brandenburger Tor').id).x, x0)
		;({ y } = dragToStart(F, 'Brandenburger Tor'))
		h.pointer('pointerup', h.model.abs(F).x - 11, y)
		assert.deepEqual([h.intents('move').length, h.intents('chronoZone').length], [1, 0])
	})

	test('AK1 a drag to both ends shows both zones, only the one under the pointer is hot', () => {
		const F = open(autumn1989, 'even')
		const { y } = dragToStart(F, 'Brandenburger Tor')
		const f = h.model.abs(F)
		h.pointer('pointermove', f.x + f.w + 900, y)
		h.frame()
		assert.deepEqual(zonesShown().zones.map((z) => [z.side, z.hot]), [['end', false], ['start', false]])
		h.pointer('pointermove', f.x + f.w + 40, y)
		h.frame()
		assert.deepEqual(zonesShown().zones.map((z) => [z.side, z.hot]), [['end', true], ['start', false]])
		assert.equal(h.scene.stats().chronoZone.side, 'end')
		h.pointer('pointerup', f.x + f.w + 40, y)
		assert.equal(h.intents('chronoZone').at(-1).side, 'end')
	})

	test('AK7 "‹ earlier" of the selected event makes way for the zone and comes back', () => {
		const F = open(autumn1989, 'even')
		const ends = () => callsOf('setChronoUi').at(-1)?.[0]?.ends ?? null
		const { c, y } = dragToStart(F, 'Brandenburger Tor')
		assert.ok(ends(), 'the pills of the dragged event')
		assert.equal(ends().left, null)
		assert.ok(ends().right)
		h.pointer('pointerup', h.model.abs(F).x - 200, y)
		h.frame()
		assert.deepEqual(h.scene.selection?.values?.() ?? [c.id], [c.id])
		assert.ok(ends().left)
	})
})
