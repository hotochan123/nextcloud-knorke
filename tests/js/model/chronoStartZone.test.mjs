/**
 * SPDX-FileCopyrightText: 2026 hotochan123
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
/*
 * Factory job 627: a release on the zone "Extend line" left of a chronology. The child moves into the unit before the
 * line's start (a logarithmic line: one step of "‹ earlier"), the line starts exactly there, every other date, the
 * date at the right end and every other item's place in the world stay.
 */
import { describe, test } from 'node:test'
import assert from 'node:assert/strict'
import { checkDate, chLabel, dateAt, decW, lineEnd, padOf, refX, shiftStart, xOf, yearValue } from '../../../src/model/chrono.js'
import { CH_W_MAX, chronoLine, fitEnd, layoutOps } from '../../../src/model/chronoFrame.js'
import { releaseText, startZoneDates, zonePossible, zoneRect } from '../../../src/model/chronoZone.js'
import { extendPlan } from '../../../src/model/chronoEdit.js'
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
const note = (id, x, y) => ({ ...item(id, { text: 'n' }, { x, y, w: 80, h: 80 }), t: 'sticky' })

function apply(items, r) {
	assert.equal(r.error, undefined)
	for (const op of r.ops) applyPatch(items.find((i) => i.id === op.id), op.p)
	return r
}
/** A chronology with these children, laid out. */
function board(ch, kids, { w = 96 + 12 * 80, ...extra } = {}) {
	const items = [{ id: ID, t: 'frame', x: 1000, y: 0, w, h: 420, r: 0, z: 'a0', parent: null, data: { title: 'T', ch }, style: {}, group: null, lock: null, ...extra }, ...kids]
	apply(items, layoutOps(modelOf(items), ID, { today: TODAY }))
	return items
}
const frame = (items) => items.find((i) => i.id === ID)
const line = (items) => chronoLine(modelOf(items), ID)
const endDate = (items) => dateAt(line(items), lineEnd(line(items), frame(items).w), frame(items).w, TODAY)
const dates = (items) => Object.fromEntries(items.filter((i) => i.parent === ID).map((i) => [i.id, i.data.at ?? [i.data.from, i.data.to]]))
/** The world x of each date of the line. */
const worldX = (items, d) => frame(items).x + xOf(line(items), d, frame(items).w, TODAY)

function release(items, id) {
	const m = modelOf(items)
	const c = m.get(id)
	assert.equal(zonePossible(m, ID, 'start', TODAY), true)
	const z = startZoneDates(m, c, TODAY)
	const r = layoutOps(m, ID, { today: TODAY, ...z.ext, dates: new Map([[id, z.dates]]), origin: new Map([[id, { x: c.x, y: c.y, parent: ID }]]) })
	return { z, r: apply(items, r) }
}

describe('job 627: released on the zone left of an even or "lens" line', () => {
	const CASES = [
		['month', '1989-09-01', ['1989-10-10', '1989-11-09', '1990-03-01'], '1989-08-01', 'Release: line +1 month'],
		['day', '2024-03-01', ['2024-03-03', '2024-03-08', '2024-03-20'], '2024-02-29', 'Release: line +1 day'],
		['week', '2024-01-01', ['2024-01-10', '2024-02-08', '2024-04-20'], '2023-12-25', 'Release: line +1 week'],
		['year', '1980', ['1982', '1985', '1999'], '1979', 'Release: line +1 year'],
		['year', '0001', ['0003', '0006', '0012'], '-1', 'Release: line +1 year'],
		['year', '-50', ['-44', '-30', '0012'], '-51', 'Release: line +1 year'],
	]
	for (const scale of ['even', 'lens']) {
		for (const [unit, start, [a, b, c], want, badge] of CASES) {
			test(`AK2 ${scale}, ${unit} from ${start}: the event on ${want}, the line one unit earlier, the rest stays`, () => {
				const items = board({ start, unit, scale, v: 2 }, [event('e1', a), event('e2', b, 'below'), event('e3', c), period('p1', b, c), note('n1', 300, 20)])
				const before = dates(items)
				const end = endDate(items)
				const at = Object.fromEntries([b, c].map((d) => [d, worldX(items, d)]))
				const n0 = frame(items).x + items.find((i) => i.id === 'n1').x
				const { z } = release(items, 'e1')
				assert.deepEqual([z.dates.at, frame(items).data.ch.start], [want, want])
				assert.equal(releaseText(line(items), z.n), badge)
				assert.deepEqual(dates(items), { ...before, e1: want })
				assert.equal(endDate(items), end, 'the date at the right end')
				// "lens": the event may leave or stretch a dense spot or a gap right of it
				if (scale === 'even' && frame(items).data.chUnitW === undefined) for (const d of [b, c]) assert.ok(Math.abs(worldX(items, d) - at[d]) < 0.02, d)
				assert.ok(Math.abs(frame(items).x + items.find((i) => i.id === 'n1').x - n0) < 0.02, 'the note')
			})
			test(`AK2 ${scale}, ${unit} from ${start}: a period starts there, its length kept`, () => {
				const items = board({ start, unit, scale, v: 2 }, [period('p1', a, b), event('e3', c)])
				const L = line(items)
				const len = xOf(L, b, 0, TODAY) - xOf(L, a, 0, TODAY)
				const { z } = release(items, 'p1')
				assert.equal(z.dates.from, want)
				const l = scale === 'lens' ? null : xOf(line(items), z.dates.to, 0, TODAY) - xOf(line(items), z.dates.from, 0, TODAY)
				if (l !== null) assert.ok(Math.abs(l - len) < 41, `${l} ${len}`)
				assert.ok(yearValue(z.dates.to) > yearValue(z.dates.from))
				assert.equal(frame(items).data.ch.start, want)
			})
		}
	}

	test('AK2, risk: the only event of a line, and a period over the whole line', () => {
		const one = board({ start: '1980', unit: 'year', scale: 'even', v: 2 }, [event('e1', '1990')])
		release(one, 'e1')
		assert.deepEqual([dates(one).e1, frame(one).data.ch.start], ['1979', '1979'])
		const full = board({ start: '1980', unit: 'year', scale: 'even', v: 2 }, [period('p1', '1980', '1991')])
		const { z } = release(full, 'p1')
		assert.deepEqual(z.dates, { from: '1979', to: '1990' })
		assert.equal(frame(full).data.ch.start, '1979')
	})

	test('AK2, risk: an event leaves a squeezed gap or makes one: the right end keeps its date', () => {
		for (const [from, others] of [['2000', ['1980', '2020']], ['1980', ['2010', '2020']], ['1990', ['1981', '1992', '2030']]]) {
			const items = board({ start: '1980', unit: 'year', scale: 'lens', v: 2 }, [event('x', from), ...others.map((d, i) => event('o' + i, d))], { w: 96 + 45 * 80 })
			const end = endDate(items)
			release(items, 'x')
			assert.equal(endDate(items), end, from)
		}
	})

	test('AK2, risk: on the test boards every event and period, the last one too (job 628), leaves the right end at its date', () => {
		for (const make of [autumn1989, germanHistory]) {
			for (const scale of ['even', 'lens']) {
				const b = make({ scale })
				const kids = b.items.filter((i) => i.parent === b.id)
				for (const { id } of kids) {
					const items = structuredClone(b.items)
					const m = modelOf(items)
					const end = () => { const l = chronoLine(m, b.id); return dateAt(l, lineEnd(l, m.get(b.id).w), m.get(b.id).w, TODAY) }
					apply(items, layoutOps(m, b.id, { today: TODAY }))
					const e0 = end()
					const z = startZoneDates(m, m.get(id), TODAY)
					apply(items, layoutOps(m, b.id, { today: TODAY, ...z.ext, dates: new Map([[id, z.dates]]) }))
					assert.equal(end(), e0, scale + ': ' + m.get(id).data.text)
				}
			}
		}
	})

	test('AK5 a line made longer by hand keeps its right end, also with "‹ earlier"', () => {
		const make = () => board({ start: '2016', unit: 'year', scale: 'even', v: 2 }, [event('e1', '2016'), event('e2', '2017', 'below')])
		const a = make()
		assert.equal(endDate(a), '2028')
		release(a, 'e1')
		assert.equal(endDate(a), '2028')
		for (const k of [1, 3]) {
			const b = make()
			const p = extendPlan(modelOf(b), ID, 'left', k, TODAY)
			apply(b, layoutOps(modelOf(b), ID, { today: TODAY, ch: p.ch, extend: p.extend }))
			assert.deepEqual([endDate(b), frame(b).data.ch.start], ['2028', String(2016 - k)], 'k ' + k)
		}
	})
})

describe('job 628: the item released on the left zone held the last date: the line gets longer, its right end stays', () => {
	const year = (scale) => ({ start: '2000', unit: 'year', scale, v: 2 })
	/** Laid out twice: the line ends by its content. */
	const fitted = (ch, kids, extra) => {
		const items = board(ch, kids, extra)
		apply(items, layoutOps(modelOf(items), ID, { today: TODAY, fit: true }))
		return items
	}
	const change = (items, id, d) => apply(items, layoutOps(modelOf(items), ID, { today: TODAY, dates: new Map([[id, d]]) }))

	test('AK1 the two lines of the report', () => {
		for (const scale of ['even', 'lens']) {
			for (const kid of [period('x', '2000', '2010'), event('x', '2005')]) {
				const items = fitted(year(scale), [kid])
				const [end, w] = [endDate(items), frame(items).w]
				release(items, 'x')
				assert.deepEqual([frame(items).data.ch.start, endDate(items)], ['1999', end], scale + ' ' + kid.data.kind)
				if (scale === 'even') assert.ok(frame(items).w > w, 'longer')
			}
		}
	})

	for (const scale of ['even', 'lens']) {
		for (const [unit, start, ds, want] of [
			['day', '2024-03-01', ['2024-03-03', '2024-03-04', '2024-04-20'], '2024-02-29'],
			['week', '2024-01-01', ['2024-01-10', '2024-01-12', '2024-08-20'], '2023-12-25'],
			['month', '1989-09-01', ['1989-10-10', '1989-11-09', '1992-03-01'], '1989-08-01'],
			['year', '1980', ['1982', '1983', '2030'], '1979'],
			['year', '-50', ['-44', '-43', '0012'], '-51'],
		]) {
			test(`AK1 ${scale}, ${unit} from ${start}: the last event, the last period, the only item`, () => {
				const [a, b, c] = ds
				for (const kids of [
					[event('e1', a), event('e2', b, 'below'), event('x', c)],
					// three close events and the last one among them: a magnifier (and a wider unit) goes with it
					[event('e1', a), event('e2', b, 'below'), event('e3', b), event('x', b)],
					[event('e1', a), period('x', b, c)],
					[event('x', c)],
					[period('x', a, c)],
				]) {
					const items = fitted({ start, unit, scale, v: 2 }, kids)
					const end = endDate(items)
					const { z } = release(items, 'x')
					assert.equal(z.dates.at ?? z.dates.from, want)
					assert.deepEqual([frame(items).data.ch.start, endDate(items)], [want, end], kids.map((k) => k.id + ' ' + (k.data.at ?? k.data.to)).join(', '))
				}
			})
		}
	}

	test('AK3 the end then stays as one set by hand, "Fit to content" shortens it, a new last date moves it again', () => {
		for (const scale of ['even', 'lens']) {
			const make = () => {
				const items = fitted(year(scale), [event('e1', '2002'), event('e2', '2006', 'below'), event('x', '2015')])
				const end = endDate(items)
				assert.equal(fitEnd(modelOf(items), ID, TODAY), null)
				release(items, 'x')
				return { items, end }
			}
			const { items, end } = make()
			change(items, 'e1', { at: '2003' })
			assert.equal(endDate(items), end, 'the last date (2006) as before')
			assert.equal(fitEnd(modelOf(items), ID, TODAY).at, '2007')
			apply(items, layoutOps(modelOf(items), ID, { today: TODAY, fit: true }))
			assert.deepEqual([endDate(items), frame(items).data.ch.start], ['2007', '1999'])
			const b = make().items
			change(b, 'e2', { at: '2008' })
			assert.equal(endDate(b), '2009', 'by its content')
		}
	})
})

describe('job 627: released on the zone left of a logarithmic line', () => {
	test('AK3 the frame one step wider, the child at the new left end, on many widths, with and without v 2 and a future', () => {
		let n = 0
		for (const v of [undefined, 2]) {
			for (const last of ['2020', '2300']) {
				for (let w = 420; w < 1600; w += 13.37) {
					for (const kid of [event('x', '2015'), period('x', '2000', '2015')]) {
						const items = board({ start: '2016', unit: 'year', scale: 'log', ref: '2026', ...(v ? { v } : {}) }, [structuredClone(kid), event('o', last, 'below')], { w })
						const [w0, x0] = [frame(items).w, frame(items).x]
						const xo = worldX(items, last)
						const rx = refX(frame(items).data.ch, w0)
						const len = kid.data.from ? items[1].w : 0
						if (!zonePossible(modelOf(items), ID, 'start', TODAY)) {
							assert.ok((rx - padOf(frame(items).data.ch)) / decW(frame(items).data.ch) > 11, `${w}: no date further back only beyond 10^11 years`)
							continue
						}
						const { z, r } = release(items, 'x')
						const step = decW(frame(items).data.ch)
						assert.ok(Math.abs(r.shift - step) < 1e-6, `${w}: grown by ${r.shift}`)
						// the future may shrink or grow for the cards: only the past part counts
						assert.ok(Math.abs(refX(frame(items).data.ch, frame(items).w) - rx - step) < 1.01, `${w}`)
						assert.ok(Math.abs(frame(items).x - (x0 - step)) < 0.011)
						assert.ok(Math.abs(worldX(items, last) - xo) < 1.02, 'the other event')
						const px = xOf(line(items), z.dates.at ?? z.dates.from, frame(items).w, TODAY)
						const pad = padOf(frame(items).data.ch)
						// (beyond 10^11 years back there is no date: the last one)
						const at = z.dates.at ?? z.dates.from
						assert.ok(px >= pad - 1e-6 && (px <= pad + 16 || at === '-100000000000'), `${w}: ${px} ${at}`)
						if (kid.data.from) assert.ok(Math.abs(items[1].w - len) < 3, `${w}: ${items[1].w} ${len}`)
						n++
					}
				}
			}
		}
		assert.ok(n > 600, String(n))
	})

	test('AK3 the badge names the years it adds, rounded', () => {
		const items = board({ start: '2016', unit: 'year', scale: 'log', ref: '2026', v: 2 }, [event('x', '2000')], { w: 96 + 4 * 128 })
		const z = startZoneDates(modelOf(items), items[1], TODAY)
		// 4 powers of ten back (9,999 years), then 5 (99,999)
		assert.equal(z.n, 90000)
		assert.equal(releaseText(line(items), z.n), 'Release: line +90,000 years')
	})
})

describe('job 627 AK1, AK6: where the zone is and when there is none', () => {
	test('AK1 12 screen px left of the frame, 64 wide, as high as the frame', () => {
		for (const s of [0.5, 1, 2]) {
			const r = zoneRect({ x: 100, y: 50, w: 500, h: 400 }, s, 'start')
			assert.deepEqual([(100 - r.x - r.w) * s, r.w * s, r.y, r.h], [12, 64, 50, 400])
		}
	})

	test('AK6 locked, too wide, before the first date', () => {
		const ok = (ch, kids, extra) => zonePossible(modelOf(board(ch, kids, extra)), ID, 'start', TODAY)
		const y = { start: '1980', unit: 'year', scale: 'even', v: 2 }
		assert.equal(ok(y, [event('e', '1985')]), true)
		const locked = board(y, [event('e', '1985')])
		frame(locked).lock = { by: 'pidbob', name: 'Bob' }
		assert.equal(zonePossible(modelOf(locked), ID, 'start', TODAY), false)
		const wide = board(y, [event('e', '1985')])
		frame(wide).w = CH_W_MAX - 40
		assert.equal(zonePossible(modelOf(wide), ID, 'start', TODAY), false)
		assert.equal(startZoneDates(modelOf(wide), wide[1], TODAY), null)
		for (const unit of ['day', 'week', 'month']) assert.equal(ok({ start: '0001-01-01', unit, scale: 'even', v: 2 }, [event('e', '0001-01-20')]), false, unit)
		// the years end at 100 billion before Christ
		assert.equal(shiftStart({ start: '-100000000000', unit: 'year' }, 1), null)
		assert.equal(ok({ start: '-100000000000', unit: 'year', scale: 'even', v: 2 }, [event('e', '-99999999998')]), false)
		const log = { start: '2016', unit: 'year', scale: 'log', ref: '2026', v: 2 }
		assert.equal(ok(log, [event('e', '2000')], { w: 96 + 14 * 128 }), false, 'a logarithmic line at the last year')
		for (let d = 3; d < 13; d += 0.25) {
			const items = board(log, [event('e', '2000')], { w: 96 + d * 128 })
			const z = startZoneDates(modelOf(items), items[1], TODAY)
			if (z !== null) assert.ok(checkDate(z.dates.at) && chLabel(z.dates.at) !== '', String(d))
		}
	})
})
