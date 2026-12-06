/**
 * SPDX-FileCopyrightText: 2026 hotochan123
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
/*
 * Factory job 365 AK7: a .bpmn file carries the label where Knorke draws it
 * (BPMNLabel of shapeLabelOf, data.labelSide), and inserting one takes the
 * side nearest to the file's BPMNLabel.
 * Factory job 367 AK7: a label slid along its side (data.labelShift) exports
 * its slid box and comes back with the same side and slide; an old belowRight
 * comes back as below, slid right.
 */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { bpmnXml, readBpmnFile } from '../../../src/board/bpmnFile.js'
import { SceneModel, shapeLabelOf } from '../../../src/model/SceneModel.js'
import { childOf, readXml, walkXml } from '../../../src/util/xmlRead.js'

const G = '01JA0000000000000000000001'
const gateway = (side, shift = null) => ({
	id: G, t: 'shape', x: 100, y: 100, w: 50, h: 50, r: 0, z: 'a1', parent: null,
	data: { kind: 'bpmnExclusive', text: 'Genehmigt?', ...(side ? { labelSide: side } : {}), ...(shift !== null ? { labelShift: shift } : {}) }, style: {},
})
const modelOf = (items) => {
	const m = new SceneModel()
	m.load(structuredClone(items))
	return m
}
const labelBounds = (xml) => {
	let b = null
	walkXml(readXml(xml), (n) => {
		if (n.name === 'BPMNShape' && b === null) b = childOf(childOf(n, 'BPMNLabel'), 'Bounds')?.attrs ?? null
	})
	return b
}
const insertedSide = (xml) => {
	const r = readBpmnFile(xml)
	assert.equal(r.ok, true)
	return r.payload.items.find((it) => it.t === 'shape').data.labelSide ?? 'below'
}
const insertedPlace = (xml) => {
	const r = readBpmnFile(xml)
	assert.equal(r.ok, true)
	const d = r.payload.items.find((it) => it.t === 'shape').data
	return [d.labelSide ?? 'below', d.labelShift ?? 0]
}

test('AK7: a gateway with its label right exports the BPMNLabel right of its box; inserting it again gives right', () => {
	const m = modelOf([gateway('right')])
	const xml = bpmnXml(m, [G])
	const b = labelBounds(xml)
	const l = shapeLabelOf(m.get(G), m.abs(G))
	assert.equal(Number(b.x), 100 + l.x)
	assert.ok(Number(b.x) >= 150, 'right of the box')
	assert.equal(insertedSide(xml), 'right')
})

test('AK7: every side survives the round trip; a file without a label side inserts below (no field)', () => {
	for (const side of ['above', 'left', 'below']) {
		assert.deepEqual(insertedPlace(bpmnXml(modelOf([gateway(side)]), [G])), [side, 0], side)
	}
	// job 367: an old belowRight comes back as below, slid right where it stood
	const old = modelOf([gateway('belowRight')])
	const [side, shift] = insertedPlace(bpmnXml(old, [G]))
	assert.equal(side, 'below')
	assert.ok(Math.abs(shift - (shapeLabelOf(old.get(G), old.abs(G)).w / 2 + 6)) <= 1, String(shift))
	assert.equal(readBpmnFile(bpmnXml(modelOf([gateway(null)]), [G])).payload.items[0].data.labelSide, undefined)
})

test('AK7: a file from another tool with the BPMNLabel above the gateway inserts above', () => {
	const xml = bpmnXml(modelOf([gateway(null)]), [G])
		.replace(/(<bpmndi:BPMNLabel>\s*<dc:Bounds x=")[^"]*(" y=")[^"]*"/, '$1105$260"')
	assert.equal(insertedSide(xml), 'above')
})

test('job 367 AK7: below slid 40 and left slid 20 export the slid box and come back with side and slide', () => {
	for (const [side, shift] of [['below', 40], ['left', 20], ['above', -15], ['right', -12]]) {
		const m = modelOf([gateway(side, shift)])
		const xml = bpmnXml(m, [G])
		const b = labelBounds(xml)
		const l = shapeLabelOf(m.get(G), m.abs(G))
		assert.equal(Number(b.x), 100 + l.x, side)
		assert.equal(Number(b.y), 100 + l.y, side)
		assert.deepEqual(insertedPlace(xml), [side, shift], side)
	}
})
