/**
 * SPDX-FileCopyrightText: 2026 hotochan123
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
/*
 * Factory job 581: pasted and duplicated events and periods go through the
 * layout of their chronology.
 * - AK1/AK2: Ctrl+D on an event: same date, same chronology, no two cards overlap, the copy selected; one undo
 * - AK3: a copied event and period pasted twice (beside the originals): their dates, no overlap, own levels
 * - AK4: an event pasted at the pointer over another chronology lies there at its own date, the line grows to it
 * - AK5: a locked chronology and a line that would get too long: nothing sent, the notice
 * - risks: a note, an event and a group of two events duplicated in one step; a cut event pasted over its chronology
 */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import * as actions from '../../../src/board/actions.js'
import { xOf } from '../../../src/model/chrono.js'
import { chronoLine } from '../../../src/model/chronoFrame.js'
import { eventCardOf } from '../../../src/model/chronoView.js'
import { ID, sticky } from './fakes.mjs'
import { open, overlap, sent, state } from './pasteHarness.mjs'

const F = ID('F1')
const G = ID('F2')
const E = (n) => ID('E' + n)
const P = (n) => ID('P' + n)

/** A stored chronology: 12 years of 80 from 2016, 360 high. */
function chrono(extra = {}, ch = { start: '2016', unit: 'year', scale: 'even' }) {
	return { id: F, t: 'frame', x: 0, y: 0, w: 960, h: 360, r: 0, z: 'a0', parent: null, data: { title: 'History', ch }, style: { fill: '#ffffff' }, group: null, lock: null, ...extra }
}
function event(n, at, extra = {}) {
	return { id: E(n), t: 'shape', x: (Number(at) - 2016) * 80 - 80, y: 60, w: 160, h: 120, r: 0, z: 'i' + n, parent: F, data: { kind: 'chEvent', at, side: 'above', text: 'E' + n }, style: {}, group: null, lock: null, ...extra }
}
function period(n, from, to, extra = {}) {
	return { id: P(n), t: 'shape', x: (Number(from) - 2016) * 80, y: 166, w: (Number(to) - Number(from)) * 80, h: 28, r: 0, z: 'j' + n, parent: F, data: { kind: 'chPeriod', from, to, text: '' }, style: {}, group: null, lock: null, ...extra }
}
const of = (h, kind, fid = F) => [...h.srv.live.values()].filter((it) => it.data?.kind === kind && it.parent === fid)
/** The cards of the events of a chronology, absolute (from the session's model). */
function cards(h, fid = F) {
	return of(h, 'chEvent', fid).map((e) => {
		const it = h.model.get(e.id)
		const a = h.model.abs(e.id)
		const c = eventCardOf(h.model, e.id)
		assert.ok(c, 'an event of a chronology')
		return { id: e.id, side: it.data.side, x: a.x + c.x, y: a.y + c.y, w: c.w, h: c.h }
	})
}
function noOverlap(list) {
	for (let i = 0; i < list.length; i++) {
		for (let j = i + 1; j < list.length; j++) assert.equal(overlap(list[i], list[j]), false, `${list[i].id} lies on ${list[j].id}`)
	}
}

test('AK1/AK2: Ctrl+D on an event: a copy with its date in its chronology, no two cards overlap, selected; one undo takes it all back', async () => {
	const h = await open([chrono(), event(1, '2020'), event(2, '2020'), event(3, '2021')])
	const before = state(h)
	h.s.select([E(1)])
	h.s.duplicate()
	const ops = await sent(h, 0)
	assert.equal(ops.filter((o) => o.o === 'put').length, 1)
	const put = ops.find((o) => o.o === 'put')
	assert.equal(put.p.parent, F)
	assert.equal(put.p.data.at, '2020')
	assert.equal(put.p.data.text, 'E1')
	assert.equal(of(h, 'chEvent').length, 4)
	// the put carries its place already: the stored copy is where the layout put it
	assert.deepEqual([h.srv.live.get(put.id).x, h.srv.live.get(put.id).y], [put.p.x, put.p.y])
	noOverlap(cards(h))
	assert.deepEqual(h.s.selection, [put.id])
	assert.equal(h.s.undoStack.done.length, 1)
	h.s.undo()
	await sent(h, 0)
	assert.deepEqual(state(h), before)
})

test('AK3: an event and a period copied and pasted twice beside the originals: their dates, their chronology, no card on another, each period on its own level', async () => {
	const h = await open([chrono(), event(1, '2020'), period(1, '2018', '2020')])
	const payload = actions.copyPayload(h.model, [E(1), P(1)], { board: 7 })
	for (let k = 0; k < 2; k++) {
		h.s.pastePayload(structuredClone(payload), 0, { inPlace: false })
		await sent(h, 0)
	}
	const evs = of(h, 'chEvent')
	const pers = of(h, 'chPeriod')
	assert.equal(evs.length, 3)
	assert.equal(pers.length, 3)
	assert.ok(evs.every((e) => e.data.at === '2020'))
	assert.ok(pers.every((p) => p.data.from === '2018' && p.data.to === '2020'))
	noOverlap(cards(h))
	noOverlap(pers.map((p) => ({ id: p.id, ...h.model.abs(p.id) })))
	assert.equal(new Set(pers.map((p) => p.y)).size, 3)
	assert.equal(h.s.undoStack.done.length, 2)
})

test('AK4: an event of one chronology pasted at the pointer over another lies there at its own date; the line grows to reach it', async () => {
	const other = chrono({ id: G, y: 1000, z: 'a1' })
	const h = await open([chrono({ w: 2000 }), event(1, '2035'), other])
	const payload = actions.copyPayload(h.model, [E(1)], { board: 7 })
	h.s.pastePayload(payload, 0, { inPlace: false, at: { x: 200, y: 1180 } })
	await sent(h, 0)
	const [copy] = of(h, 'chEvent', G)
	assert.ok(copy, 'in the other chronology')
	assert.equal(copy.data.at, '2035')
	const g = h.srv.live.get(G)
	assert.ok(g.w > 960, 'the line grew')
	const px = xOf(chronoLine(h.model, G), '2035', g.w)
	assert.ok(px > 960 && px <= g.w, 'its date lies on the grown line')
	assert.ok(copy.x <= px + 0.5 && px <= copy.x + copy.w + 0.5, 'its box holds its point')
	assert.equal(of(h, 'chEvent', F).length, 1)
})

test('AK5: a locked chronology takes no copy, a paste that would make the line too long is refused: nothing sent, the notice', async () => {
	const h = await open([chrono({ lock: { by: 'x' } }), event(1, '2020')])
	const n = h.tr.calls.length
	h.s.select([E(1)])
	h.s.duplicate()
	assert.equal((await sent(h, n)).length, 0)
	assert.equal(h.infos.at(-1)[1], 'ch-locked')
	assert.equal(h.s.undoStack.done.length, 0)

	const d = await open([chrono({}, { start: '2016', unit: 'day', scale: 'even' }), sticky(ID('N1'), { x: 0, y: 2000 })])
	const m = d.tr.calls.length
	const far = { knorke: 1, board: 9, origin: [0, 0], tags: [], items: [
		{ id: E(9), t: 'shape', x: 0, y: 0, w: 160, h: 120, r: 0, parent: null, data: { kind: 'chEvent', at: '1500', side: 'above', text: 'far' }, style: {}, group: null },
		{ id: ID('N9'), t: 'sticky', x: 0, y: 300, w: 200, h: 200, r: 0, parent: null, data: { text: 'with it' }, style: { fill: '#a8d8f8' }, group: null },
	] }
	// the event's centre lands in the chronology, the note below it
	d.s.pastePayload(far, 0, { inPlace: false, at: { x: 300, y: 400 } })
	assert.equal((await sent(d, m)).length, 0)
	assert.equal(d.infos.at(-1)[1], 'ch-long')
	assert.equal(d.srv.live.size, 2)
})

test('risk: a note, an event and a group of two events duplicated together: the note 20 aside, the events laid out, the new group kept; one undo step', async () => {
	const h = await open([
		chrono(), event(1, '2019'), event(2, '2022', { group: 'g1' }), event(3, '2023', { group: 'g1' }),
		sticky(ID('N1'), { x: 100, y: 600, group: null, lock: null }),
	])
	const before = state(h)
	h.s.select([E(1), E(2), E(3), ID('N1')])
	h.s.duplicate()
	const puts = (await sent(h, 0)).filter((o) => o.o === 'put')
	assert.equal(puts.length, 4)
	const note = puts.find((o) => o.t === 'sticky')
	assert.deepEqual([note.p.x, note.p.y, note.p.parent], [120, 620, null])
	const evs = puts.filter((o) => o.p.data.kind === 'chEvent')
	assert.ok(evs.every((o) => o.p.parent === F))
	const grouped = evs.filter((o) => typeof o.p.group === 'string')
	assert.equal(grouped.length, 2)
	assert.equal(grouped[0].p.group, grouped[1].p.group)
	assert.notEqual(grouped[0].p.group, 'g1')
	assert.equal(of(h, 'chEvent').length, 6)
	noOverlap(cards(h))
	assert.equal(h.s.undoStack.done.length, 1)
	h.s.undo()
	await sent(h, 0)
	assert.deepEqual(state(h), before)
})

test('risk: an event near the edge is duplicated into its chronology (never onto the board), a cut one pasted over the chronology takes its date', async () => {
	// the card's box ends 10 left of the frame's right edge: 20 aside its centre would still be inside, its copy must be too
	const h = await open([chrono(), event(1, '2027', { x: 870, w: 90 })])
	h.s.select([E(1)])
	h.s.duplicate()
	await sent(h, 0)
	assert.equal(of(h, 'chEvent').length, 2)
	noOverlap(cards(h))

	const c = await open([chrono(), event(1, '2020'), event(2, '2020')])
	const payload = actions.copyPayload(c.model, [E(1)], { board: 7 })
	c.s.deleteNow([E(1)])
	await sent(c, 0)
	c.s.pastePayload(payload, 0, { inPlace: false, at: { x: 700, y: 100 } })
	await sent(c, 0)
	const evs = of(c, 'chEvent')
	assert.equal(evs.length, 2)
	assert.ok(evs.every((e) => e.data.at === '2020'))
	noOverlap(cards(c))
})

test('AK9: an event pasted on the free board and a chronology duplicated whole stay as they were pasted', async () => {
	const h = await open([chrono(), event(1, '2020')])
	const payload = actions.copyPayload(h.model, [E(1)], { board: 7 })
	h.s.pastePayload(payload, 0, { inPlace: false, at: { x: 3000, y: 3000 } })
	const [loose] = (await sent(h, 0)).filter((o) => o.o === 'put')
	assert.deepEqual([loose.p.parent, loose.p.x, loose.p.y], [null, 2920, 2940])
	const n = h.tr.calls.length
	h.s.select([F])
	h.s.duplicate()
	const ops = await sent(h, n)
	assert.ok(ops.every((o) => o.o === 'put'), 'no layout patch for a chronology copied whole')
	const frame = ops.find((o) => o.t === 'frame')
	const kid = ops.find((o) => o.t === 'shape')
	assert.deepEqual([frame.p.x, frame.p.y], [20, 20])
	assert.deepEqual([kid.p.parent, kid.p.x, kid.p.y], [frame.id, h.model.get(E(1)).x, h.model.get(E(1)).y])
})
