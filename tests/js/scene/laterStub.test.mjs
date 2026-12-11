/**
 * SPDX-FileCopyrightText: 2026 hotochan123
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

/**
 * Factory job 584: the dashed stub "later" behind the end of a chronology's line stays inside its frame
 * (scene/nodes/emptyHints.js laterStubs, paintLaterStubs). Before, the frame's edge of a chronology without room
 * for cards (48 behind the end of its line) ran through the word, which started 36 behind the end.
 */

import { test, describe, afterEach } from 'node:test'
import assert from 'node:assert/strict'
import { SceneModel } from '../../../src/model/SceneModel.js'
import { chronoTexts, setChronoTexts } from '../../../src/model/chrono.js'
import { lineWidth } from '../../../src/model/planView.js'
import { autumn1989 } from '../../../dev/e2e/fixtures/boards6b.mjs'
import { LATER_FONT, laterStubs, paintLaterStubs } from '../../../src/scene/nodes/emptyHints.js'

const X = 100
const Y = 300
const W = 2 * 48 + 12 * 80
/** A chronology at (100, 300): v 2 has the margin 48 at both ends of its line, v undefined none; fw the room of the cards. */
const chrono = (ch = {}, o = {}) => ({
	id: 'c', t: 'frame', x: X, y: Y, w: W, h: 420, r: 0, z: 'a1', parent: null,
	data: { title: 'History', ch: { start: '2016', unit: 'year', scale: 'even', v: 2, ...ch } }, style: {}, ...o,
})
const modelOf = (items) => {
	const m = new SceneModel()
	m.load(items)
	return m
}
const stubs = (ch, o, scale = 1, pills = null) => laterStubs(modelOf([chrono(ch, o)]), ['c'], scale, pills)
const EDGE = X + W
const tw = (word) => lineWidth(word, LATER_FONT)

const later0 = chronoTexts().later
afterEach(() => setChronoTexts({ later: later0 }))

describe('job 584: "later" inside the chronology', () => {
	test('AK1: a new chronology without room for cards (48 behind the line): the word below the dashes, all of it inside', () => {
		const [st] = stubs()
		const x0 = EDGE - 48
		assert.deepEqual(st, { id: 'c', x: x0, y: st.y, len: 30, text: 'later', tx: x0 + 6, ty: st.y + 12 })
		assert.ok(st.tx + tw('later') <= EDGE - 6, 'the word ends 6 before the edge')
		assert.ok(st.x + st.len <= EDGE - 6, 'the dashes end before the edge')
	})

	test('AK2: the German word "später" still fits below the dashes', () => {
		setChronoTexts({ later: 'später' })
		const [st] = stubs()
		assert.equal(st.text, 'später')
		assert.equal(st.tx, EDGE - 48 + 6)
		assert.equal(st.ty, st.y + 12)
		assert.ok(st.tx + tw('später') <= EDGE - 6, 'ends at ' + (st.tx + tw('später')) + ', edge ' + EDGE)
	})

	test('AK3: with room for cards the word stays beside the dashes', () => {
		const [st] = stubs({ fw: 80 })
		const x0 = EDGE - 48 - 80
		assert.deepEqual(st, { id: 'c', x: x0, y: st.y, len: 30, text: 'later', tx: x0 + 36, ty: st.y })
		assert.ok(st.tx + tw('later') <= EDGE - 6)
		// the board "Herbst 1989" has such room
		const a = autumn1989()
		const m = modelOf(a.items)
		const f = m.get(a.id)
		const [h] = laterStubs(m, [a.id], 1)
		assert.equal(h.tx, h.x + 36)
		assert.equal(h.ty, h.y)
		assert.ok(h.tx + tw('later') <= f.x + f.w - 6)
	})

	test('AK4: too narrow for the word: dashes only, ending 6 before the edge; not one dash: no stub; no margin at all: as before', () => {
		assert.deepEqual(stubs({ v: undefined, fw: 20 }).map((s) => [s.len, s.text, 'tx' in s]), [[14, null, false]])
		assert.equal(stubs({ v: undefined, fw: 11 })[0].len, 5)
		assert.deepEqual(stubs({ v: undefined, fw: 10 }), [], 'R − 6 < 5')
		const [old] = stubs({ v: undefined })
		assert.deepEqual(old, { id: 'c', x: EDGE, y: old.y, len: 30, text: 'later', tx: EDGE + 36, ty: old.y }, 'right of the frame')
	})

	test('AK5: for every room 0…140 and both words the frame\'s edge runs neither through the word nor through the dashes', () => {
		for (const word of ['later', 'später']) {
			setChronoTexts({ later: word })
			for (const v of [undefined, 2]) {
				for (let fw = 0; fw <= 140; fw++) {
					const R = (v === 2 ? 48 : 0) + fw
					const list = stubs({ v, ...(fw > 0 ? { fw } : {}) })
					assert.ok(list.length <= 1)
					for (const st of list) {
						const at = word + ' v' + v + ' R' + R
						assert.equal(st.x, EDGE - R, at)
						if (st.text !== null) assert.ok(!(st.tx < EDGE && EDGE < st.tx + tw(word)), 'word ' + at)
						if (R > 0) {
							assert.ok(st.x + st.len <= EDGE - 6, 'dashes ' + at)
							if (st.text !== null) assert.ok(st.tx + tw(word) <= EDGE - 6, 'word inside ' + at)
						}
					}
					if (R >= 6 + tw(word) + 6) assert.equal(list[0]?.text, word, 'a word wherever it fits: ' + word + ' R' + R)
				}
			}
		}
	})

	test('AK6: painted as laid out; no word where the pill "later ›" shows or the zoom makes it unreadable', () => {
		const calls = []
		const c = new Proxy({}, {
			get: (t, k) => (k in t ? t[k] : (...a) => { calls.push([k, ...a]) }),
			set: (t, k, v) => { t[k] = v; return true },
		})
		const [st] = stubs()
		assert.equal(paintLaterStubs(c, [st]), 1)
		assert.deepEqual(calls.find((x) => x[0] === 'moveTo'), ['moveTo', st.x, st.y])
		assert.deepEqual(calls.find((x) => x[0] === 'lineTo'), ['lineTo', st.x + st.len, st.y])
		assert.deepEqual(calls.find((x) => x[0] === 'fillText'), ['fillText', 'later', st.tx, st.ty])
		assert.equal(c.textAlign, 'left')
		assert.equal(c.textBaseline, 'middle')

		const [pill] = stubs({}, {}, 1, 'c')
		assert.deepEqual(pill, { id: 'c', x: st.x, y: st.y, len: 30, text: null })
		const [far] = stubs({}, {}, 0.2)
		assert.deepEqual(far, { id: 'c', x: st.x, y: st.y, len: 30, text: null })
		const [narrow] = stubs({ v: undefined, fw: 20 }, {}, 1, 'c')
		assert.equal(narrow.len, 14)
		calls.length = 0
		paintLaterStubs(c, [pill, narrow])
		assert.equal(calls.filter((x) => x[0] === 'fillText').length, 0)
		assert.deepEqual(calls.filter((x) => x[0] === 'lineTo').map((x) => x[1] - st.x), [30, narrow.x + 14 - st.x])
	})

	test('the place does not depend on the zoom; a locked, rotated or logarithmic chronology has no stub', () => {
		assert.deepEqual(stubs({}, {}, 2), stubs({}, {}, 1))
		assert.deepEqual(stubs({}, {}, 0.8), stubs({}, {}, 1))
		assert.deepEqual(stubs({}, { lock: { by: 'u', at: 1 } }), [])
		assert.deepEqual(stubs({}, { r: 90 }), [])
		assert.deepEqual(stubs({ scale: 'log' }), [])
	})
})
