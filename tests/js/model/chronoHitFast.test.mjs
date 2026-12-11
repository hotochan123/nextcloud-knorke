/**
 * SPDX-FileCopyrightText: 2026 hotochan123
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
/*
 * Factory job 577 (the hit test of a chronology stays fast): SceneModel keeps the line of a chronology
 * (its magnifiers) and its dense spots until the next change of the model, instead of computing both
 * for every event under the pointer.
 * - AK1 a hit test over 2000 stacked events takes under 50 ms ("Even" and "Lens")
 * - AK2 line and dense spots are computed once for a row of hit tests without a change
 * - AK3 after apply, setBoxesLocal, moveLocal and load a hit test answers like a freshly loaded model
 */
import { describe, test } from 'node:test'
import assert from 'node:assert/strict'
import { eventSize } from '../../../src/model/chronoFrame.js'
import { SceneModel } from '../../../src/model/SceneModel.js'

const wire = (it, i) => ({ r: 0, z: 'i' + String(i).padStart(6, '0'), group: null, lock: null, style: {}, ...it })
const chrono = (scale, w = 2000) => ({ id: 'f', t: 'frame', x: 0, y: 0, w, h: 600, parent: null, data: { title: 'C', ch: { start: '1990', unit: 'year', scale, v: 2 } } })
const ev = (id, at, x = 300) => ({ id, t: 'shape', x, y: 100, w: 184, h: 200, parent: 'f', data: { kind: 'chEvent', at, side: 'above', text: id } })

/** n events whose boxes all lie on each other, in nine months of one year (one dense spot). */
function stacked(scale, n) {
	const items = [chrono(scale)]
	for (let i = 0; i < n; i++) items.push(ev('e' + i, '1995-0' + (1 + i % 9) + '-11'))
	return items.map(wire)
}

/** A model that counts how often the children of the chronology are listed. */
class Counting extends SceneModel {
	calls = 0

	childrenOf(id) {
		if (id === 'f') this.calls++
		return super.childrenOf(id)
	}
}

/** In every box, below the cards and above the points: every event is asked, none hits. */
const STEM = [330, 230]

describe('job 577: the hit test of a chronology with many stacked events', () => {
	for (const scale of ['even', 'lens']) {
		test(`AK1 ${scale}: 2000 stacked events, a point that asks every one of them, under 50 ms`, () => {
			const m = new SceneModel()
			m.load(stacked(scale, 2000))
			assert.equal(eventSize(m.get('e0').data).kind, 'card', 'cards: the dense spots count')
			assert.equal(m.query(STEM[0], STEM[1], STEM[0], STEM[1]).length, 2001, 'the point lies in every box')
			assert.equal(m.hitTest(...STEM, 4), null, 'no event hits there, so all are asked')
			let best = Infinity
			for (let i = 0; i < 3; i++) {
				const t = performance.now()
				m.hitTest(...STEM, 4)
				best = Math.min(best, performance.now() - t)
			}
			assert.ok(best < 50, `took ${best.toFixed(1)} ms`)
		})

		test(`AK2 ${scale}: two hit tests without a change list the events at most twice, a change once more`, () => {
			const m = new Counting()
			m.load(stacked(scale, 200))
			m.calls = 0
			m.hitTest(...STEM, 4)
			m.hitTest(...STEM, 4)
			assert.ok(m.calls >= 1 && m.calls <= 2, `${m.calls} listings`)
			const before = m.calls
			m.apply({ upserts: [{ ...m.get('e0'), data: { ...m.get('e0').data, at: '2001-05-05' } }] })
			m.calls = 0
			m.hitTest(...STEM, 4)
			assert.equal(m.calls, before, 'computed anew after the change, once')
		})
	}
})

/** What a grid of points over the events hits. */
function hits(m) {
	const out = []
	for (let y = 90; y <= 310; y += 4) {
		for (let x = 380; x <= 700; x += 5) out.push(m.hitTest(x, y, 0) ?? '-')
	}
	return out.join(' ')
}

/** Four events close together (a dense spot: compact cards, on a "lens" line a magnifier) and one far away. */
function small(scale) {
	return [chrono(scale), ev('a', '1995-01-01', 400), ev('b', '1995-02-01', 410), ev('c', '1995-03-01', 420), ev('d', '1995-04-01', 430), ev('z', '1998-06-01', 500)].map(wire)
}

const fresh = (items) => {
	const m = new SceneModel()
	m.load(items)
	return m
}

describe('job 577 AK3: no stale line after a change', () => {
	for (const scale of ['even', 'lens']) {
		const changes = {
			'apply: an event leaves the dense spot': (m, items) => {
				const d = { ...items.find((it) => it.id === 'd'), data: { ...items.find((it) => it.id === 'd').data, at: '2004-04-01' } }
				m.apply({ upserts: [d] })
				return items.map((it) => (it.id === 'd' ? d : it))
			},
			'apply: an event of the dense spot is removed': (m, items) => {
				m.apply({ removes: ['d'] })
				return items.filter((it) => it.id !== 'd')
			},
			'apply: an event joins and makes a spot dense': (m, items) => {
				const e = wire(ev('e', '1995-03-15', 425), 9)
				m.apply({ upserts: [e] })
				return [...items, e]
			},
			'apply: the line changes its scale': (m, items) => {
				const f = { ...items[0], data: { ...items[0].data, ch: { ...items[0].data.ch, scale: scale === 'even' ? 'lens' : 'even' } } }
				m.apply({ upserts: [f] })
				return [f, ...items.slice(1)]
			},
			'setBoxesLocal: the chronology gets narrower than its events': (m, items) => {
				m.setBoxesLocal(new Map([['f', { w: 420 }]]))
				return [{ ...items[0], w: 420 }, ...items.slice(1)]
			},
			'moveLocal: an event moves': (m, items) => {
				m.moveLocal(['d'], 60, 0)
				return items.map((it) => (it.id === 'd' ? { ...it, x: it.x + 60 } : it))
			},
			'load: another board': (m, items) => {
				const next = items.filter((it) => it.id !== 'a' && it.id !== 'b')
				m.load(next)
				return next
			},
		}
		for (const [name, change] of Object.entries(changes)) {
			test(`${scale}, ${name}: the hits equal those of a freshly loaded model`, () => {
				// three events close together are no dense spot, a fourth makes it one
				const items = name.includes('joins') ? small(scale).filter((it) => it.id !== 'd') : small(scale)
				const m = fresh(items)
				// the line and its dense spots are in the store now
				const before = hits(m)
				assert.match(before, /[abcd]/, 'the grid hits events')
				const after = change(m, items)
				const got = hits(m)
				// (ok, not equal: a failure would print both grids)
				assert.ok(got === hits(fresh(after)), 'the hits of a freshly loaded model')
				assert.ok(got !== before, 'the change shows in the hits')
			})
		}
	}
})
