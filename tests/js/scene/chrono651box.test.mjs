/**
 * SPDX-FileCopyrightText: 2026 hotochan123
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
/*
 * Factory job 651, round 1 (review-ui 1): between the label step and the card step a selected event is framed around
 * its drawn label and anchor (KonvaRenderer.chronoEventBox, used by the selection outline and the handles' frame),
 * not around its hidden card, so the frame crosses no neighbour's name.
 */
import { test, before } from 'node:test'
import assert from 'node:assert/strict'
import { TODAY, chronology } from '../../../dev/e2e/fixtures/boards6b.mjs'

const ctx2d = {
	font: '10px sans-serif',
	fontKerning: 'auto',
	save() {},
	restore() {},
	clearRect() {},
	fillRect() {},
	getImageData: (x, y, w, h) => ({ data: new Uint8ClampedArray(w * h * 4).map((v, i) => (i % 4 === 3 ? 255 : 40)) }),
	measureText(text) {
		const fs = Number(/(\d+(?:\.\d+)?)px/.exec(this.font)?.[1] ?? 10)
		return { width: Array.from(text).length * 0.5 * fs, fontBoundingBoxAscent: 0.8 * fs, fontBoundingBoxDescent: 0.2 * fs }
	},
}

const WAR = [
	['1618-05-23', 'Prager Fenstersturz', 'P', 'big'], ['1620-11-08', 'Schlacht am Weißen Berg bei Prag', 'P'],
	['1622-04-27', 'Schlacht bei Wiesloch (Mingolsheim)', 'P'], ['1625-06-01', 'Christian IV. greift in den Krieg ein', 'P'],
	['1626-08-27', 'Schlacht bei Lutter am Barenberge', 'P'], ['1629-03-06', 'Restitutionsedikt Ferdinands II.', 'G'],
	['1630-07-06', 'Gustav Adolf landet auf Usedom', 'P', 'image'], ['1631-05-20', 'Zerstörung Magdeburgs', 'G'],
	['1632-11-16', 'Schlacht bei Lützen, Tod Gustav Adolfs', 'P'], ['1635-05-30', 'Prager Frieden', 'P'],
	['1648-10-24', 'Westfälischer Friede in Münster und Osnabrück', 'P', 'big'],
]
const PERIODS = [['1618', '1623', 'Böhmisch-Pfälzischer Krieg', 'indigo', true], ['1635', '1648', 'Schwedisch-Französischer Krieg', 'salbei', true]]

let renderer
let model
let fid

before(async () => {
	globalThis.document = { documentElement: { dataset: {}, lang: 'en' }, createElement: () => ({ style: {}, getContext: () => ctx2d }) }
	await import('konva/lib/Core')
	const { KonvaRenderer } = await import('../../../src/scene/KonvaRenderer.js')
	const { SceneModel } = await import('../../../src/model/SceneModel.js')
	const b = chronology('Dreißigjähriger Krieg', { start: '1618', unit: 'year', scale: 'even', v: 2 }, 96 + 31 * 80, WAR, PERIODS, 'X', undefined, true)
	fid = b.id
	model = new SceneModel()
	model.load(b.items.map((it, i) => ({ ...it, r: 0, z: 'i' + String(i).padStart(3, '0'), group: null, lock: null })))
	renderer = new KonvaRenderer(null, model, { today: TODAY })
})

const cut = (a, b) => a.x < b.x + b.w - 1e-6 && b.x < a.x + a.w - 1e-6 && a.y < b.y + b.h - 1e-6 && b.y < a.y + a.h - 1e-6

for (const s of [0.26, 0.31, 0.45]) {
	test(`at ${s * 100} %: the frame of a selected event is its label, and with the selection gap it crosses no other label`, () => {
		const L = renderer.chronoLabels(fid, s)
		assert.ok(L.length >= 4, `${L.length} labels`)
		const g = 4 / s
		for (const l of L) {
			const box = renderer.chronoEventBox(l.id, s)
			assert.deepEqual([box.x, box.y, box.w, box.h].map((v) => Math.round(v * 1e6)), [l.x, l.y, l.w, l.h].map((v) => Math.round(v * 1e6)), l.title)
			const card = model.abs(l.id)
			assert.ok(!(box.w === card.w && box.h === card.h), 'not the hidden card')
			const gapped = { x: box.x - g, y: box.y - g, w: box.w + 2 * g, h: box.h + 2 * g }
			for (const o of L) if (o.id !== l.id) assert.ok(!cut(gapped, o), `${l.title} over ${o.title}`)
		}
	})
}

test('an event without a label (it left a full row): a small box around its anchor on the line', () => {
	const s = 0.26
	const shown = new Set(renderer.chronoLabels(fid, s).map((l) => l.id))
	const left = model.childrenOf(fid).filter((id) => model.get(id).data.kind === 'chEvent' && !shown.has(id))
	assert.ok(left.length > 0, 'some leave at 26 %')
	for (const id of left) {
		const box = renderer.chronoEventBox(id, s)
		assert.ok(Math.abs(box.w * s - 12) < 1e-6 && Math.abs(box.h * s - 12) < 1e-6, '12 screen px')
	}
})

test('outside the label step and for anything but an event: no box (the card or the stored box)', () => {
	const ev = model.childrenOf(fid).find((id) => model.get(id).data.kind === 'chEvent')
	const per = model.childrenOf(fid).find((id) => model.get(id).data.kind === 'chPeriod')
	assert.equal(renderer.chronoEventBox(ev, 0.6), null)
	assert.equal(renderer.chronoEventBox(ev, 0.2), null)
	assert.equal(renderer.chronoEventBox(per, 0.31), null)
	assert.equal(renderer.chronoEventBox(fid, 0.31), null)
})
