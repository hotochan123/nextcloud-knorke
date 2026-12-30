/**
 * SPDX-FileCopyrightText: 2026 hotochan123
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
/*
 * Factory job 647: search hits named by what they are (board/search.js
 * hitWhat, components/labels.js searchHitLabel), AK1–AK3 and the risks.
 */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { SceneModel } from '../../../src/model/SceneModel.js'
import { hitWhat, searchBoard } from '../../../src/board/search.js'
import { searchHitLabel } from '../../../src/components/labels.js'
import { ID, frame, shape, sticky, textItem } from './fakes.mjs'

const de = JSON.parse(readFileSync(new URL('../../../l10n/de.json', import.meta.url), 'utf8')).translations

const CH = { start: '2000', unit: 'year', scale: 'even', v: 2 }
const TL = { start: '2026-11-02', unit: 'week' }
const LANES = { l00000001: { o: 'i0', h: 100, t: 'Design' }, l00000002: { o: 'i1', h: 100, t: 'Build' } }

function model(items) {
	const m = new SceneModel()
	m.load(items)
	return m
}

const thread = (id, text, extra = {}) => ({ id, item: null, x: 0, y: 0, resolved: false, comments: [{ id: id + 'c', parts: [text], name: 'A', at: 1 }], ...extra })

/** One item of each kind, each with "Kaffee" in its text, top to bottom. */
function board() {
	const at = (n) => ({ x: 0, y: n * 1000 })
	const sh = (n, data) => shape(ID(n), { ...at(n), data: { text: 'Kaffee', ...data } })
	return [
		sh(1, { kind: 'chEvent', at: '2001' }),
		sh(2, { kind: 'chPeriod', from: '2001', to: '2003' }),
		sh(3, { kind: 'tlBar', from: '2026-11-02', to: '2026-11-09' }),
		sh(4, { kind: 'tlMilestone', at: '2026-11-02' }),
		sh(5, { kind: 'bpmnTask' }),
		sh(6, { kind: 'iconStar' }),
		sh(7, { kind: 'rect' }),
		sh(8, { kind: 'image' }),
		sh(9, { kind: 'database' }),
		frame(ID(10), { ...at(10), w: 800, h: 400, data: { title: 'Kaffee', ch: CH } }),
		frame(ID(11), { ...at(11), data: { title: 'Kaffee', lanes: LANES, tl: TL } }),
		frame(ID(12), { ...at(12), data: { title: 'Kaffee', lanes: LANES } }),
		frame(ID(13), { ...at(13), data: { title: 'Kaffee' } }),
		sticky(ID(14), { ...at(14), data: { text: 'Kaffee' } }),
		sticky(ID(15), { ...at(15), data: { text: 'Kaffee' }, style: { fill: '#a8d8f8', flat: 'on' } }),
		textItem(ID(16), { ...at(16), data: { text: 'Kaffee' } }),
		shape(ID(17), { ...at(17), data: { kind: 'zzFuture', text: 'Kaffee' } }),
	]
}

test('AK1: every hit says what it is; AK2: kind and order stay', () => {
	const { hits } = searchBoard(model(board()), [thread('1x', 'Kaffee?', { x: 0, y: 99000 })], 'kaffee')
	assert.deepEqual(hits.map((h) => [h.what, h.kind]), [
		['event', 'shape'], ['period', 'shape'], ['bar', 'shape'], ['milestone', 'shape'],
		['bpmn:bpmnTask', 'shape'], ['symbol', 'shape'], ['shape', 'shape'], ['shape', 'shape'], ['shape', 'shape'],
		['chrono', 'frame'], ['plan', 'frame'], ['lanes', 'frame'], ['frame', 'frame'],
		['note', 'note'], ['note', 'note'], ['text', 'text'], ['shape', 'shape'], ['comment', 'comment'],
	])
	assert.deepEqual(hits.map((h) => h.id).slice(0, 17), board().map((i) => i.id))
})

test('AK1: hitWhat of a table, a broken chronology and odd input', () => {
	assert.equal(hitWhat({ t: 'table', data: {} }), 'table')
	assert.equal(hitWhat({ t: 'frame', data: { title: 'x', ch: { start: 'nope' } } }), 'frame', 'an invalid data.ch is a plain frame')
	assert.equal(hitWhat({ t: 'shape', data: {} }), 'shape')
	assert.equal(hitWhat({ t: 'shape', data: { kind: 'bpmn' } }), 'shape')
	assert.equal(hitWhat(null), 'shape')
})

test('AK3: the names, never a key; German as in de.json', () => {
	const names = {
		event: 'Event', period: 'Period', bar: 'Bar', milestone: 'Milestone', symbol: 'Symbol',
		chrono: 'Chronology', plan: 'Project plan', lanes: 'Swimlanes', frame: 'Frame',
		note: 'Note', text: 'Text', table: 'Table', shape: 'Shape',
		'bpmn:bpmnTask': 'Task', 'bpmn:bpmnExclusive': 'Exclusive gateway', 'bpmn:bpmnStart': 'Start event',
		'bpmn:bpmnZz': 'Shape', zzFuture: 'Shape',
	}
	for (const [what, en] of Object.entries(names)) {
		assert.equal(searchHitLabel({ what, kind: 'shape' }), en, what)
		assert.equal(typeof de[en], 'string', `German for ${en}`)
	}
	assert.equal(de.Event, 'Ereignis')
	assert.notEqual(searchHitLabel({ what: 'event', kind: 'shape' }), searchHitLabel({ what: 'shape', kind: 'shape' }))
	assert.equal(searchHitLabel({ what: 'comment', kind: 'comment', resolved: true }), 'Resolved comment')
	assert.equal(searchHitLabel({ what: 'comment', kind: 'comment' }), 'Open comment')
	assert.equal(searchHitLabel({ kind: 'frame' }), 'Frame', 'a hit without what falls back to its kind')
})

test('Risk: the current hit is kept by kind and id when a frame becomes a chronology', () => {
	const before = searchBoard(model([frame(ID(1), { data: { title: 'Kaffee' } })]), [], 'kaffee').hits[0]
	const after = searchBoard(model([frame(ID(1), { w: 800, h: 400, data: { title: 'Kaffee', ch: CH } })]), [], 'kaffee').hits[0]
	assert.equal(after.what, 'chrono')
	assert.equal(before.kind + ':' + before.id, after.kind + ':' + after.id)
})

/** A mind map: root "Arbeitszeiterfassung", children "Mobile Erfassung" (o i1) and "Auswertungen" (o i0, so first). */
function mindmap(id, extra = {}) {
	const R = 'nr0000000'
	const A = 'na0000000'
	const B = 'nb0000000'
	return {
		id, t: 'mindmap', x: 0, y: 0, w: 400, h: 200, r: 0, z: 'i0', parent: null,
		data: {
			nodes: { br: { [R]: { o: 'i0' } }, ba: { [A]: { o: 'i1', p: R } }, bb: { [B]: { o: 'i0', p: R } } },
			texts: { br: { [R]: 'Arbeitszeiterfassung' }, ba: { [A]: 'Mobile Erfassung im Außendienst' }, bb: { [B]: 'Auswertungen für die Erfassung' } },
		},
		style: {},
		...extra,
	}
}

test('Round 1 (user-tester): every node of a mind map is a hit of its own, in tree order', () => {
	const m = model([mindmap(ID(1), { y: 0 }), sticky(ID(2), { y: 500, data: { text: 'Erfassung prüfen' } })])
	const { hits } = searchBoard(m, [], 'erfassung')
	assert.deepEqual(hits.map((h) => [h.kind, h.what, h.id, h.item, h.node]), [
		['mmnode', 'mmnode', ID(1) + '/nr0000000', ID(1), 'nr0000000'],
		['mmnode', 'mmnode', ID(1) + '/nb0000000', ID(1), 'nb0000000'],
		['mmnode', 'mmnode', ID(1) + '/na0000000', ID(1), 'na0000000'],
		['note', 'note', ID(2), ID(2), undefined],
	])
	assert.equal(hits[2].before + hits[2].match + hits[2].after, 'Mobile Erfassung im Außendienst')
	assert.deepEqual(searchBoard(m, [], 'mobile').hits.map((h) => h.node), ['na0000000'])
	assert.equal(searchHitLabel(hits[0]), 'Mind map node')
	assert.equal(de['Mind map node'], 'Mindmap-Knoten')
})

test('Round 1 (user-tester): a note pad is found by its title and named "Note pad"', () => {
	const pad = { id: ID(1), t: 'pad', x: 0, y: 0, w: 300, h: 300, r: 0, z: 'i0', parent: null, data: { title: 'Ideensammlung der Auszubildenden' }, style: {} }
	const { hits } = searchBoard(model([pad]), [], 'auszubildenden')
	assert.deepEqual(hits.map((h) => [h.kind, h.what, h.id]), [['pad', 'pad', ID(1)]])
	assert.equal(searchHitLabel(hits[0]), 'Note pad')
	assert.equal(de['Note pad'], 'Notizblock')
})
