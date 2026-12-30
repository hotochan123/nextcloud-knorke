/**
 * SPDX-FileCopyrightText: 2026 hotochan123
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
/*
 * Factory job 630: an event or period of an even or "lens" chronology gets a date before the line's start. The line
 * starts earlier and its right end keeps its date, also when the item held the last one.
 */
import { describe, test } from 'node:test'
import assert from 'node:assert/strict'
import { dateAt, lineEnd, yearValue } from '../../../src/model/chrono.js'
import { chronoLine, fitEnd, layoutOps } from '../../../src/model/chronoFrame.js'
import { applyPatch } from '../../../src/model/paths.js'
import { autumn1989, germanHistory } from '../../../dev/e2e/fixtures/boards6b.mjs'

const TODAY = '2026-12-10'
const ID = 'f0000001'

function modelOf(items) {
	const map = new Map(items.map((i) => [i.id, i]))
	return { has: (id) => map.has(id), get: (id) => map.get(id), childrenOf: (id) => items.filter((i) => i.parent === id).map((i) => i.id), abs: (id) => (map.has(id) ? { ...map.get(id), r: 0 } : null) }
}
const item = (id, data, extra = {}) => ({ id, t: 'shape', x: 0, y: 0, w: 160, h: 72, r: 0, z: 'b' + id, parent: ID, data, style: {}, group: null, lock: null, ...extra })
const event = (id, at, side = 'above') => item(id, { kind: 'chEvent', at, side, text: 'E ' + at })
const period = (id, from, to) => item(id, { kind: 'chPeriod', from, to, text: 'P' })
const frame = (items, id = ID) => items.find((i) => i.id === id)

function lay(items, o = {}, id = ID) {
	const r = layoutOps(modelOf(items), id, { today: TODAY, ...o })
	assert.equal(r.error, undefined)
	for (const op of r.ops) applyPatch(items.find((i) => i.id === op.id), op.p)
	return r
}
const type = (items, id, d, fid = ID) => lay(items, { dates: new Map([[id, d]]) }, fid)
function endDate(items, id = ID) {
	const l = chronoLine(modelOf(items), id)
	return dateAt(l, lineEnd(l, frame(items, id).w), frame(items, id).w, TODAY)
}
/** A chronology with these children whose line ends by its content. */
function fitted(ch, kids) {
	const items = [{ id: ID, t: 'frame', x: 1000, y: 0, w: 96 + 12 * 80, h: 420, r: 0, z: 'a0', parent: null, data: { title: 'T', ch }, style: {}, group: null, lock: null }, ...structuredClone(kids)]
	lay(items)
	lay(items, { fit: true })
	return items
}

describe('job 630: a date before the start of the line keeps its right end', () => {
	for (const scale of ['even', 'lens']) {
		for (const [unit, start, [a, b, c], near, far] of [
			['day', '2024-03-01', ['2024-03-03', '2024-03-04', '2024-04-20'], '2024-02-29', '2023-12-24'],
			['week', '2024-01-01', ['2024-01-10', '2024-01-12', '2024-08-20'], '2023-12-30', '2022-11-11'],
			['month', '1989-09-01', ['1989-10-10', '1989-11-09', '1992-03-01'], '1989-08-31', '1985-02-14'],
			['month', '1989-09-15', ['1989-10-10', '1989-11-09', '1992-03-01'], '1989-08-31', '1985-02-14'],
			['year', '1980', ['1982', '1983', '2030'], '1979', '1899'],
			['year', '0001', ['0003', '0004', '0030'], '-1', '-70'],
			['year', '-50', ['-44', '-43', '0012'], '-51', '-200'],
		]) {
			test(`AK1 ${scale}, ${unit} from ${start}: the last event, the last period, the only item`, () => {
				for (const at of [near, far]) {
					for (const kids of [
						[event('e1', a), event('e2', b, 'below'), event('x', c)],
						// close events: a magnifier (and a wider unit) goes with the last one
						[event('e1', a), event('e2', b, 'below'), event('e3', b), event('x', b)],
						[event('e1', a), period('x', b, c)],
						[event('x', c)],
						[period('x', a, c)],
					]) {
						const items = fitted({ start, unit, scale, v: 2 }, kids)
						const end = endDate(items)
						type(items, 'x', kids.at(-1).data.at ? { at } : { from: at, to: at })
						const name = at + ': ' + kids.map((k) => k.id + ' ' + (k.data.at ?? k.data.to)).join(', ')
						assert.ok(yearValue(frame(items).data.ch.start) <= yearValue(at), name)
						assert.equal(endDate(items), end, name)
						// the next layout leaves it there
						lay(items)
						assert.equal(endDate(items), end, name + ', laid again')
					}
				}
			})
		}
	}

	test('AK2, risk: on the test boards every event and period, with the magnifiers and gaps that come and go', () => {
		for (const [make, at] of [[autumn1989, '1988-01-20'], [germanHistory, '1850']]) {
			for (const scale of ['even', 'lens']) {
				const b = make({ scale })
				for (const { id, data } of b.items.filter((i) => i.parent === b.id)) {
					const items = structuredClone(b.items)
					lay(items, {}, b.id)
					const end = endDate(items, b.id)
					const start = frame(items, b.id).data.ch.start
					type(items, id, data.at ? { at } : { from: at, to: at }, b.id)
					assert.ok(yearValue(frame(items, b.id).data.ch.start) < yearValue(start), data.text)
					assert.equal(endDate(items, b.id), end, scale + ': ' + data.text)
					lay(items, {}, b.id)
					assert.equal(endDate(items, b.id), end, scale + ', laid again: ' + data.text)
				}
			}
		}
	})

	test('AK3 "Fit to content" shortens it on the right, a new last date within the line moves the end again', () => {
		for (const scale of ['even', 'lens']) {
			const make = () => {
				const items = fitted({ start: '2000', unit: 'year', scale, v: 2 }, [event('e1', '2002'), event('e2', '2006', 'below'), event('x', '2015')])
				assert.equal(fitEnd(modelOf(items), ID, TODAY), null)
				const end = endDate(items)
				type(items, 'x', { at: '1995' })
				assert.equal(endDate(items), end)
				return items
			}
			const a = make()
			assert.equal(fitEnd(modelOf(a), ID, TODAY).at, '2007')
			const start = frame(a).data.ch.start
			lay(a, { fit: true })
			assert.deepEqual([endDate(a), frame(a).data.ch.start], ['2007', start])
			const b = make()
			type(b, 'e2', { at: '2008' })
			assert.equal(endDate(b), '2009')
		}
	})

	test('AK3 a date within the line or at its start lets the end follow the content', () => {
		for (const scale of ['even', 'lens']) {
			for (const at of ['2000', '2004']) {
				const items = fitted({ start: '2000', unit: 'year', scale, v: 2 }, [event('e1', '2012'), event('x', '2030')])
				type(items, 'x', { at })
				assert.deepEqual([endDate(items), frame(items).data.ch.start], ['2013', '2000'], scale + ' ' + at)
			}
		}
	})

	test('events pasted before the start: their dates are no change, the line is laid as for children stored there', () => {
		for (const scale of ['even', 'lens']) {
			const items = fitted({ start: '1900', unit: 'year', scale, v: 2 }, ['1902', '1901', '1901', '1902', '1901', '1921'].map((at, i) => event('k' + i, at)))
			items.push(event('p0', '1879'), event('p1', '1877'))
			const pasted = layoutOps(modelOf(items), ID, { today: TODAY, dates: new Map([['p0', { at: '1879' }], ['p1', { at: '1877' }]]) })
			assert.deepEqual(pasted, layoutOps(modelOf(items), ID, { today: TODAY }), scale)
		}
	})
})
