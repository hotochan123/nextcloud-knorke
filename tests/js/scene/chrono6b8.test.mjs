/**
 * SPDX-FileCopyrightText: 2026 hotochan123
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
/*
 * Factory job 550 (design round 6b step 8: length by content, the edge):
 * - AK1 the end by content (contentEnd) for each unit; "Herbst 1989" ends on 1 Jan 1990, "Deutsche Geschichte" in 2021
 * - AK2 layoutOps: the line shrinks when its last date goes, keeps a length made by hand while that end stays, the cards
 *   get room right of the end (data.ch.fw), none outside the frame (no overlap: the tests of steps 6 and 7)
 * - AK3 a dragged event stops at the last day of the line ("End of line · Dec 31, 1989"), the zone "Extend line" shows;
 *   it stays on its line (y), Ctrl too; a period stops with its end on the last day
 * - AK4 on the zone: hot, "Release: line +1 month", the release gives the intent chronoZone; 1 px beside: a move; Esc
 * - AK6 the stub "later" in the live picture (not for a locked chronology, not in view mode)
 */
import { test, describe, afterEach, beforeEach } from 'node:test'
import assert from 'node:assert/strict'
import { callsOf, setupScene } from './sceneHarness.mjs'
import { autumn1989, germanHistory, TODAY } from '../../../dev/e2e/fixtures/boards6b.mjs'
import { contentEnd, dateAt, lineEnd } from '../../../src/model/chrono.js'
import { chronoLine, layoutOps, lineYOf } from '../../../src/model/chronoFrame.js'
import { lineEndOf, zoneDates, zoneRect, onZone, releaseText, edgeText } from '../../../src/model/chronoZone.js'
import { laterStubs } from '../../../src/scene/nodes/emptyHints.js'
import { END_GAP_PX, endPills } from '../../../src/model/chronoEdit.js'
import { buildChrono } from '../../../src/scene/nodes/frame.js'
import { chronoViews } from '../../../src/model/chronoView.js'
import { applyPatch } from '../../../src/model/paths.js'
import { dateLanguage, setDateLanguage } from '../../../src/model/timeFormat.js'

/** A model over plain items (children relative to their frame), enough for the pure functions. */
function modelOf(items) {
	const get = (id) => items.find((i) => i.id === id)
	return {
		has: (id) => items.some((i) => i.id === id),
		get,
		childrenOf: (id) => items.filter((i) => i.parent === id).map((i) => i.id),
		abs: (id) => {
			const i = get(id)
			const p = i.parent ? get(i.parent) : null
			return { ...i, x: i.x + (p?.x ?? 0), y: i.y + (p?.y ?? 0), r: 0 }
		},
	}
}
const endDate = (m, id) => {
	const f = m.get(id)
	const ch = chronoLine(m, id)
	return dateAt(ch, lineEnd(ch, f.w), f.w, TODAY)
}
const apply = (items, ops) => {
	for (const op of ops) applyPatch(items.find((i) => i.id === op.id), op.p)
}
const cards = (m, id) => m.childrenOf(id).map((c) => m.abs(c)).filter((c) => c.data.kind === 'chEvent')

let lang
beforeEach(() => {
	lang = dateLanguage()
	setDateLanguage('en')
})
afterEach(() => setDateLanguage(lang))

describe('job 550 AK1: the end by content', () => {
	test('the start of the unit after the last date plus 7 days, at least 4 units', () => {
		const month = { start: '1989-09-01', unit: 'month', scale: 'even' }
		assert.deepEqual(contentEnd(month, '1989-12-22'), { n: 4, at: '1990-01-01' })
		assert.deepEqual(contentEnd(month, '1989-12-28'), { n: 5, at: '1990-02-01' })
		assert.deepEqual(contentEnd(month, '1989-09-04'), { n: 4, at: '1990-01-01' }, 'at least 4 units')
		assert.deepEqual(contentEnd({ start: '1945', unit: 'year', scale: 'even' }, '2020-03-22'), { n: 76, at: '2021' })
		assert.deepEqual(contentEnd({ start: '1945', unit: 'year', scale: 'lens' }, '2020'), { n: 76, at: '2021' })
		assert.deepEqual(contentEnd({ start: '2027-01-04', unit: 'week', scale: 'even' }, '2027-02-01'), { n: 6, at: '2027-02-15' })
		assert.deepEqual(contentEnd({ start: '2027-01-04', unit: 'day', scale: 'even' }, '2027-01-10'), { n: 14, at: '2027-01-18' })
		assert.equal(contentEnd({ start: '1945', unit: 'year', scale: 'log' }, '2020'), null, 'a logarithmic line keeps its end')
		assert.equal(contentEnd(month, null), null)
	})

	for (const scale of ['even', 'lens']) {
		test(`the test boards (${scale}): "Herbst 1989" ends on 1 Jan 1990, "Deutsche Geschichte" in 2021`, () => {
			const a = autumn1989({ scale })
			assert.equal(endDate(modelOf(a.items), a.id), '1990-01-01')
			assert.equal(lineEndOf(modelOf(a.items), a.id, TODAY).last, '1989-12-31')
			const g = germanHistory({ scale })
			assert.equal(endDate(modelOf(g.items), g.id), '2021')
		})
	}
})

describe('job 550 AK2: layoutOps and the end', () => {
	test('"Herbst 1989": every event inside the frame, the frame wider than the line (fw)', () => {
		for (const scale of ['even', 'lens']) {
			const a = autumn1989({ scale })
			const m = modelOf(a.items)
			const f = m.get(a.id)
			assert.ok(Number.isInteger(f.data.ch.fw) && f.data.ch.fw >= 80, 'room right of the end')
			const cs = cards(m, a.id)
			for (const c of cs) assert.ok(c.x >= f.x - 0.5 && c.x + c.w <= f.x + f.w + 0.5, c.data.text)
		}
	})

	test('deleting the last event shrinks the line; dragging it back to the front too; undo restores', () => {
		const a = autumn1989()
		const m = modelOf(a.items)
		const last = a.items.find((i) => i.data?.text === 'Brandenburger Tor')
		const r = layoutOps(m, a.id, { today: TODAY, drop: new Set([last.id]) })
		const items = structuredClone(a.items)
		apply(items, r.ops)
		// the last date is now 7 Dec 1989: 14 Dec still in December, the end stays on 1 Jan 1990
		assert.equal(endDate(modelOf(items.filter((i) => i.id !== last.id)), a.id), '1990-01-01')
		// the three December events go: the end comes in to 1 Dec
		const dec = a.items.filter((i) => ['Führungsanspruch gestrichen', 'Runder Tisch', 'Brandenburger Tor', 'Zehn-Punkte-Programm'].includes(i.data?.text)).map((i) => i.id)
		const r2 = layoutOps(m, a.id, { today: TODAY, drop: new Set(dec) })
		const it2 = structuredClone(a.items).filter((i) => !dec.includes(i.id))
		apply(it2, r2.ops)
		assert.equal(endDate(modelOf(it2), a.id), '1990-01-01', 'Egon Krenz ends on 3 Dec: + 7 days is still December')
		const back = structuredClone(a.items)
		apply(back, r2.inverse)
		assert.deepEqual(back.find((i) => i.id === a.id), a.items.find((i) => i.id === a.id), 'the inverse restores the frame')
	})

	test('a line made longer by hand keeps its length when its end by content stays; a new last date sets it again', () => {
		const ch = { start: '2016', unit: 'year', scale: 'even', v: 2 }
		const items = [
			{ id: 'f', t: 'frame', x: 0, y: 0, w: 96 + 12 * 80, h: 360, r: 0, parent: null, data: { title: 'T', ch }, style: {} },
			{ id: 'e1', t: 'shape', x: 0, y: 0, w: 184, h: 142, r: 0, parent: 'f', data: { kind: 'chEvent', at: '2017', side: 'above', text: 'A' }, style: {} },
			{ id: 'e2', t: 'shape', x: 0, y: 0, w: 184, h: 142, r: 0, parent: 'f', data: { kind: 'chEvent', at: '2020', side: 'above', text: 'B' }, style: {} },
		]
		const m = modelOf(items)
		// 2017 → 2018: the last date (2020) stays, its end (2021) too: the 12 units drawn by hand stay
		let r = layoutOps(m, 'f', { today: TODAY, dates: new Map([['e1', { at: '2018' }]]) })
		apply(items, r.ops)
		assert.equal(endDate(m, 'f'), '2028')
		// 2020 → 2022: a new end by content (2023)
		r = layoutOps(m, 'f', { today: TODAY, dates: new Map([['e2', { at: '2022' }]]) })
		apply(items, r.ops)
		assert.equal(endDate(m, 'f'), '2023')
		assert.equal(m.get('f').w - 48 - (m.get('f').data.ch.fw ?? 0), 48 + 7 * 80)
		// the ends "later ›" add a unit: kept while the end by content stays
		r = layoutOps(m, 'f', { today: TODAY, extend: { left: 0, right: 80 } })
		apply(items, r.ops)
		assert.equal(endDate(m, 'f'), '2024')
		r = layoutOps(m, 'f', { today: TODAY, dates: new Map([['e1', { at: '2019' }]]) })
		apply(items, r.ops)
		assert.equal(endDate(m, 'f'), '2024')
	})
})

describe('job 550: the zone, pure', () => {
	test('12 screen px right of the frame, 64 wide, as high as the frame; a release puts the event into the new unit', () => {
		assert.deepEqual(zoneRect({ x: 100, y: 50, w: 500, h: 400 }, 1), { x: 612, y: 50, w: 64, h: 400 })
		assert.deepEqual(zoneRect({ x: 100, y: 50, w: 500, h: 400 }, 0.5), { x: 624, y: 50, w: 128, h: 400 })
		const r = zoneRect({ x: 100, y: 50, w: 500, h: 400 }, 1)
		assert.equal(onZone(r, { x: 612, y: 60 }), true)
		assert.equal(onZone(r, { x: 611, y: 60 }), false, '1 px beside')
		const a = autumn1989()
		const m = modelOf(a.items)
		const bt = a.items.find((i) => i.data?.text === 'Brandenburger Tor')
		assert.deepEqual(zoneDates(m, bt, TODAY), { dates: { at: '1990-01-01' }, n: 1 })
		assert.equal(releaseText(chronoLine(m, a.id), 1), 'Release: line +1 month')
		assert.equal(edgeText('1989-12-31'), 'End of line · Dec 31, 1989')
	})
})

/** "Herbst 1989" at (100, 300) in the world: its frame and children. */
function autumnAt(o = {}) {
	const a = autumn1989()
	const items = structuredClone(a.items).map((i) => (i.id === a.id ? { ...i, x: 100, y: 300, ...o } : i))
	return { id: a.id, items }
}

describe('job 550 AK3, AK4: dragging to the end of the line', () => {
	let h = null
	afterEach(() => {
		h?.restore()
		h = null
	})
	const setup = (items) => {
		h = setupScene(items)
		h.frame()
		return h
	}
	const lastZones = () => callsOf('setPlanZones').at(-1)?.[0] ?? null
	const card = (text) => {
		const it = h.model.all?.().find?.((i) => i.data?.text === text)
		return it ?? [...h.model.ids()].map((id) => h.model.get(id)).find((i) => i.data?.text === text)
	}

	test('AK3 "Brandenburger Tor" stops on 31 Dec 1989; the badge names the end; the zone shows; y stays', () => {
		const b = autumnAt()
		setup(b.items)
		const bt = card('Brandenburger Tor')
		const a0 = h.model.abs(bt.id)
		const x = a0.x + a0.w - 60
		const y = a0.y + a0.h - 30
		h.pointer('pointerdown', x, y)
		h.pointer('pointermove', x + 10, y)
		h.pointer('pointermove', x + 300, y + 200)
		h.frame()
		const st = h.scene.stats()
		assert.equal(st.chronoStop, '1989-12-31')
		assert.equal(st.timeBadge, 'End of line · Dec 31, 1989')
		assert.equal(h.model.abs(bt.id).y, a0.y, 'only along the line')
		const f = h.model.abs(b.id)
		assert.deepEqual(st.chronoZone.rect, { x: f.x + f.w + 12, y: f.y, w: 64, h: f.h })
		assert.equal(st.chronoZone.hot, false)
		const z = lastZones()
		assert.deepEqual([z.zones.length, z.zones[0].label, z.zones[0].hot], [1, 'Extend line', false])
		// AK4: 1 px beside the zone, released: a move (to the last day), no chronoZone
		h.pointer('pointermove', f.x + f.w + 11, y)
		h.pointer('pointerup', f.x + f.w + 11, y)
		assert.equal(h.intents('chronoZone').length, 0)
		assert.equal(h.intents('move').length, 1)
		assert.equal(lastZones(), null, 'the zone goes with the drag')
	})

	test('AK4 on the zone: hot, "Release: line +1 month"; the release gives chronoZone (no move)', () => {
		const b = autumnAt()
		setup(b.items)
		const bt = card('Brandenburger Tor')
		const a0 = h.model.abs(bt.id)
		const f = h.model.abs(b.id)
		h.pointer('pointerdown', a0.x + a0.w - 60, a0.y + a0.h - 30)
		h.pointer('pointermove', a0.x + a0.w - 60 + 10, a0.y + a0.h - 30)
		h.pointer('pointermove', f.x + f.w + 40, f.y + 40)
		h.frame()
		const st = h.scene.stats()
		assert.equal(st.chronoZone.hot, true)
		assert.equal(st.chronoZone.n, 1)
		assert.equal(st.timeBadge, 'Release: line +1 month')
		assert.equal(lastZones().zones[0].hot, true)
		h.pointer('pointerup', f.x + f.w + 40, f.y + 40)
		assert.equal(h.intents('move').length, 0)
		const i = h.intents('chronoZone').at(-1)
		assert.deepEqual([i.id, i.chrono, i.origin.parent], [bt.id, b.id, b.id])
	})

	test('AK4 Esc: no intent, no zone; AK3 Ctrl drags along the line too', () => {
		const b = autumnAt()
		setup(b.items)
		const bt = card('Brandenburger Tor')
		const a0 = h.model.abs(bt.id)
		h.pointer('pointerdown', a0.x + a0.w - 60, a0.y + a0.h - 30)
		h.pointer('pointermove', a0.x + a0.w - 60 + 10, a0.y + a0.h - 30, { ctrlKey: true })
		h.pointer('pointermove', a0.x + a0.w - 60 + 400, a0.y + 300, { ctrlKey: true })
		h.frame()
		assert.equal(h.model.abs(bt.id).y, a0.y)
		assert.equal(h.scene.stats().chronoStop, '1989-12-31')
		h.key('Escape')
		h.frame()
		assert.equal(h.intents('chronoZone').length + h.intents('move').length, 0)
		assert.equal(lastZones(), null)
		assert.equal(h.model.abs(bt.id).x, a0.x, 'back where it was')
	})

	test('AK3 a period stops with its end on the last day and keeps its length', () => {
		const b = autumnAt()
		setup(b.items)
		const p = card('Egon Krenz Generalsekretär')
		const a0 = h.model.abs(p.id)
		// pressed on its band off the line's zone (12 screen px around the line make a new event or period)
		h.pointer('pointerdown', a0.x + 20, a0.y + 1)
		h.pointer('pointermove', a0.x + 30, a0.y + 1)
		h.pointer('pointermove', a0.x + 2000, a0.y + 1)
		h.frame()
		assert.equal(h.scene.stats().chronoStop, '1989-12-31')
		const L = lineEndOf(h.model, b.id, TODAY)
		const a1 = h.model.abs(p.id)
		assert.ok(Math.abs(a1.x + a1.w - (L.a.x + L.x - 80 / 31)) < 3, 'its end on 31 Dec')
	})

	test('AK3 a locked chronology: no zone', () => {
		const b = autumnAt({ lock: { by: 'pidbob', name: 'Bob' } })
		setup(b.items)
		assert.equal(zoneRect && lastZones(), null)
		assert.equal(laterStubs(h.model, [b.id], 1).length, 0, 'AK6: no stub on a locked chronology')
	})
})

describe('job 550 AK6: the stub "later"', () => {
	test('one per unlocked even or "lens" chronology at the end of its line; no text where the pill "later ›" shows', () => {
		const b = autumnAt()
		const m = modelOf(b.items)
		const L = lineEndOf(m, b.id, TODAY)
		const y = L.a.y + lineYOf(m.get(b.id).data, L.a.h)
		// (job 584) with the length of its dashes and the place of its word: beside the dashes, the room of the cards is wide enough
		assert.deepEqual(laterStubs(m, [b.id], 1), [{ id: b.id, x: L.a.x + L.x, y, len: 30, text: 'later', tx: L.a.x + L.x + 36, ty: y }])
		assert.equal(laterStubs(m, [b.id], 1, b.id)[0].text, null)
		const log = structuredClone(b.items)
		log[0].data.ch = { ...log[0].data.ch, scale: 'log' }
		assert.equal(laterStubs(modelOf(log), [b.id], 1).length, 0)
	})

	test('the pill "later ›" sits behind the end of the line, not at the frame\'s edge beyond the room of the cards', () => {
		const b = autumnAt()
		const m = modelOf(b.items)
		const f = m.get(b.id)
		assert.ok(f.data.ch.fw >= 80, 'the board has room for its cards right of the line')
		const L = lineEndOf(m, b.id, TODAY)
		for (const s of [1, 0.5]) {
			const p = endPills(m, b.id, s, { earlier: 'earlier', later: 'later' })
			assert.equal(p.right.x, L.a.x + L.x + 48 + END_GAP_PX / s)
			assert.ok(p.right.x + p.right.w < f.x + f.w, 'inside the frame')
		}
		// without room for cards it stays where it was: right of the frame
		const plain = structuredClone(b.items)
		delete plain[0].data.ch.fw
		const q = endPills(modelOf(plain), b.id, 1, { earlier: 'earlier', later: 'later' })
		assert.equal(q.right.x, f.x + f.w + END_GAP_PX)
	})

	test('AK6 the node of the chronology (what an export draws): the line ends at its end, no stub, no "later"', () => {
		class Node {
			constructor(a = {}) {
				this.attrs = { ...a }
				this.kids = []
			}

			setAttrs(a) { Object.assign(this.attrs, a) }
			visible(v) { this.attrs.visible = v }
			getAttr(k) { return this.attrs[k] }
			transformsEnabled() {}
			add(...k) { this.kids.push(...k) }
			destroy() {}
		}
		const ctx = { Group: class extends Node {}, Rect: class extends Node {}, Text: class extends Node {}, Shape: class extends Node {} }
		const all = (n, out = []) => {
			out.push(n)
			for (const k of n.kids ?? []) all(k, out)
			return out
		}
		const a = autumn1989({ scale: 'lens' })
		const m = modelOf(a.items)
		const f = m.get(a.id)
		const v = chronoViews(m, a.id, { today: TODAY, lang: 'en' }).items.get(a.id)
		const g = buildChrono(ctx, f, f.w, f.h, TODAY, [], v, {})
		const texts = all(g).map((n) => n.attrs.text).filter((t) => typeof t === 'string')
		assert.ok(!texts.includes('later') && !texts.includes('Extend line'))
		// the line: its stroke ends at the end of the line, not at the frame's margin
		let to = null
		for (const n of all(g)) {
			if (typeof n.attrs.sceneFunc !== 'function' || n.attrs.dash) continue
			const segs = []
			let at = null
			n.attrs.sceneFunc({ beginPath() {}, moveTo(x, y) { at = { x, y } }, lineTo(x, y) { segs.push([at, { x, y }]) }, strokeShape() {}, fillShape() {}, arc() {}, setAttr() {}, fillText() {} }, n)
			for (const [p0, p1] of segs) if (p0 && p0.y === lineYOf(f.data, f.h) && p1.y === lineYOf(f.data, f.h) && p0.x === 48) to = p1.x
		}
		assert.equal(to, lineEnd(chronoLine(m, a.id), f.w))
		assert.ok(to < f.w - 48 - 80, 'the room of the cards lies right of it')
	})
})
