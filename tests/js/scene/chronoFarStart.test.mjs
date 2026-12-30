/**
 * SPDX-FileCopyrightText: 2026 hotochan123
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
/*
 * Factory job 774, F40 and F41: a "With magnifier" chronology whose start moves far back (a typed date, a switch from
 * the logarithmic scale): the new years count as long as they are drawn, with their gap squeezed.
 */
import { describe, test } from 'node:test'
import assert from 'node:assert/strict'
import { CH_FW_MAX, xOf } from '../../../src/model/chrono.js'
import { chronoLine, layoutOps } from '../../../src/model/chronoFrame.js'
import { applyPatch } from '../../../src/model/paths.js'

const TODAY = '2026-12-10'
const ID = 'f0000001'
const event = (id, at) => ({ id, t: 'shape', x: 0, y: 0, w: 160, h: 72, r: 0, z: 'b' + id, parent: ID, data: { kind: 'chEvent', at, side: 'above', text: 'E ' + at }, style: {}, group: null, lock: null })

function board(ch, ats) {
	const items = [{ id: ID, t: 'frame', x: 0, y: 0, w: 1056, h: 420, r: 0, z: 'a0', parent: null, data: { title: 'T', ch: { start: '1950', v: 2, unit: 'year', ...ch } }, style: {}, group: null, lock: null }, ...ats.map((at, i) => event('e' + i, at))]
	const map = new Map(items.map((i) => [i.id, i]))
	const m = { has: (id) => map.has(id), get: (id) => map.get(id), childrenOf: (id) => items.filter((i) => i.parent === id).map((i) => i.id), abs: (id) => ({ ...map.get(id), r: 0 }) }
	const lay = (o = {}) => {
		const r = layoutOps(m, ID, { today: TODAY, ...o })
		for (const op of r.ops ?? []) applyPatch(map.get(op.id), op.p)
		return r
	}
	lay()
	const f = map.get(ID)
	const at = (id) => xOf(chronoLine(m, ID), map.get(id).data.at, f.w, TODAY)
	return { m, f, lay, at, get: (id) => map.get(id) }
}

describe('job 774 F40/F41: a start far back on a line with magnifier', () => {
	for (const date of ['1789', '-753', '-3000']) {
		test('F41 typing ' + date + ' keeps the right end in the world', () => {
			const b = board({ scale: 'lens' }, ['1955', '1960'])
			const right = b.f.x + b.f.w - (b.f.data.ch.fw ?? 0)
			const r = b.lay({ dates: new Map([['e1', { at: date }]]) })
			assert.equal(r.error, undefined)
			assert.equal(b.get('e1').data.at, date)
			assert.ok(Math.abs(b.f.x + b.f.w - (b.f.data.ch.fw ?? 0) - right) < 0.5, 'right end ' + right + ' -> ' + (b.f.x + b.f.w))
			assert.ok(b.f.x > -1000 && b.f.w < 2500, 'x ' + b.f.x + ' w ' + b.f.w)
			assert.ok(b.at('e1') > 0 && b.at('e0') > b.at('e1') + 200)
			assert.deepEqual(b.lay().ops, [])
		})
	}
	test('F40 from logarithmic to "With magnifier": every event on its own place, the area within its limit', () => {
		const b = board({ scale: 'log' }, ['1955', '-753', '-44', '1789', '2020'])
		const r = b.lay({ ch: { ...b.f.data.ch, scale: 'lens' } })
		assert.equal(r.error, undefined)
		const xs = ['e1', 'e2', 'e3', 'e0', 'e4'].map(b.at)
		for (let i = 1; i < xs.length; i++) assert.ok(xs[i] > xs[i - 1] + 100, xs.join())
		assert.ok(xs[0] > 0 && xs[4] < b.f.w && b.f.w < 3000)
		assert.ok((b.f.data.ch.fw ?? 0) <= CH_FW_MAX)
		assert.deepEqual(b.lay().ops, [])
	})
	test('F40 dates the line cannot reach refuse the whole change', () => {
		const b = board({ scale: 'log', unit: 'month', start: '1950-01-01' }, ['1955', '-753'])
		const before = JSON.stringify(b.f)
		assert.equal(b.lay({ ch: { ...b.f.data.ch, scale: 'lens' } }).error, 'long')
		assert.equal(JSON.stringify(b.f), before)
	})
})
