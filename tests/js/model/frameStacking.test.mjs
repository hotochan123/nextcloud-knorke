/**
 * SPDX-FileCopyrightText: 2026 hotochan123
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
/*
 * Factory job 658: a frame lies above older frames together with everything inside it.
 * - AK1 two overlapping frames A (older) and B (newer, as frame, project plan, chronology,
 *   swimlanes): every item of B's subtree lies above every item of A's; loose content above both;
 *   the order stays total (antisymmetric, transitive)
 * - AK2 inside a frame: inner frames with their content by z, the frame's loose content above
 * - AK3 hitTest: what lies below the inside of B is covered; B's own items and A's items outside B
 *   stay hit; mouse and finger tolerance at zoom 0.5, 1 and 2
 * - AK9 sorting a large board costs at most twice the flat order of before
 */
import { test, describe } from 'node:test'
import assert from 'node:assert/strict'
import { SceneModel } from '../../../src/model/SceneModel.js'
import { cmpOrder } from '../../../src/model/zorder.js'
import { layerRank } from '../../../src/model/registry.js'
import { TOUCH_HIT_PX } from '../../../src/model/tokens.js'

const id = (s) => ('01JQ658' + s).padEnd(26, '0')
const A = id('A')
const NA = id('NA')
const SA = id('SA')
const IA = id('IA')
const NIA = id('NIA')
const B = id('B')
const NB = id('NB')
const XB = id('XB')
const L = id('L')

const frame = (fid, x, y, w, h, z, data = {}, parent = null) => ({ id: fid, t: 'frame', x, y, w, h, r: 0, z, parent, data: { title: 'Rahmen', ...data }, style: { fill: '#ffffff' } })
const note = (nid, x, y, z, parent) => ({ id: nid, t: 'sticky', x, y, w: 200, h: 200, r: 0, z, parent, data: { text: 'Idee' }, style: { fill: '#fff6b7' } })
const rect = (sid, x, y, z, parent) => ({ id: sid, t: 'shape', x, y, w: 160, h: 100, r: 0, z, parent, data: { kind: 'rect', text: '' }, style: { fill: '#a8d8f9' } })

const LANES = { l00000001: { o: 'i0', h: 300, t: 'Planung' }, l00000002: { o: 'i1', h: 300, t: 'Umsetzung' } }
/** B in its four kinds, each with two children of its own kind (XB the second). */
const KINDS = {
	frame: { data: {}, kids: (p) => [note(NB, 40, 60, 'a0', p), rect(XB, 300, 60, 'a1', p)] },
	plan: {
		data: { title: 'Projektplan', lanes: LANES, tl: { start: '2027-01-04', unit: 'week', v: 2 } },
		kids: (p) => [
			{ id: NB, t: 'shape', x: 336, y: 80, w: 160, h: 48, r: 0, z: 'a0', parent: p, data: { kind: 'tlBar', text: 'Entwurf' }, style: { fill: '#a2d9fe' } },
			{ id: XB, t: 'shape', x: 396, y: 93, w: 22, h: 22, r: 0, z: 'a0', parent: p, data: { kind: 'tlMilestone', text: 'Abnahme' }, style: {} },
		],
	},
	chrono: {
		data: { title: 'Chronologie', ch: { start: '2016', unit: 'year', scale: 'even' } },
		kids: (p) => [
			{ id: NB, t: 'shape', x: 40, y: 60, w: 160, h: 120, r: 0, z: 'a0', parent: p, data: { kind: 'chEvent', at: '2018', side: 'above', text: 'Gründung' }, style: {} },
			{ id: XB, t: 'shape', x: 40, y: 400, w: 160, h: 20, r: 0, z: 'a1', parent: p, data: { kind: 'chPeriod', from: '2018', to: '2020', text: 'Aufbau' }, style: {} },
		],
	},
	lanes: { data: { title: 'Swimlanes', lanes: LANES }, kids: (p) => [note(NB, 40, 60, 'a0', p), note(XB, 300, 360, 'a1', p)] },
}

/**
 * A (older, z a0) at (0, 0) 1000 × 800 with a note, a shape and an inner frame with a note, all with
 * high keys; B (newer, z a1) at (500, 300) 1000 × 800 of the given kind with low keys; a loose note
 * at (1600, 1200). NA (600..800, 400..600) lies wholly under B, SA (700..860, 100..200) outside it.
 *
 * @param {string} kind key of KINDS
 * @return {SceneModel}
 */
function board(kind = 'frame') {
	const k = KINDS[kind]
	const m = new SceneModel()
	m.load([
		frame(A, 0, 0, 1000, 800, 'a0'),
		note(NA, 600, 400, 'z9', A),
		rect(SA, 700, 100, 'z8', A),
		frame(IA, 50, 50, 300, 300, 'z5', {}, A),
		note(NIA, 20, 40, 'z9', IA),
		frame(B, 500, 300, 1000, 800, 'a1', k.data),
		...k.kids(B),
		note(L, 1600, 1200, 'a0', null),
	])
	return m
}

/** Antisymmetric and transitive over every pair and triple. */
function total(m, ids) {
	for (const a of ids) {
		for (const b of ids) {
			if (a === b) continue
			assert.equal(Math.sign(m.compareOrder(a, b)), -Math.sign(m.compareOrder(b, a)), 'antisymmetric ' + a + ' ' + b)
			for (const c of ids) {
				if (c === a || c === b) continue
				if (m.compareOrder(a, b) < 0 && m.compareOrder(b, c) < 0) assert.ok(m.compareOrder(a, c) < 0, 'transitive')
			}
		}
	}
}

describe('job 658 AK1: a frame with its content above an older frame with its content', () => {
	for (const kind of Object.keys(KINDS)) {
		test(`B as ${kind}: every item of B above every item of A, the loose note above both`, () => {
			const m = board(kind)
			const subA = [A, ...m.descendantsOf(A)]
			const subB = [B, ...m.descendantsOf(B)]
			assert.equal(subA.length, 5)
			assert.equal(subB.length, 3)
			for (const b of subB) {
				for (const a of subA) assert.ok(m.compareOrder(b, a) > 0, `${b} above ${a}`)
			}
			for (const x of [...subA, ...subB]) assert.ok(m.compareOrder(L, x) > 0, 'loose above ' + x)
			total(m, m.ids())
			assert.deepEqual(m.sortByOrder([...m.ids()].reverse()), m.sortByOrder(m.ids()))
		})
	}

	test('A brought to the front (a higher z) takes its content along above B', () => {
		const m = board()
		m.apply({ upserts: [{ ...m.get(A), z: 'a2' }] })
		for (const a of [A, ...m.descendantsOf(A)]) {
			for (const b of [B, NB, XB]) assert.ok(m.compareOrder(a, b) > 0, `${a} above ${b}`)
		}
	})

	test('a note dragged from A into B (its parent changes) takes its place in B; the summary says reordered', () => {
		const m = board()
		const sum = m.apply({ upserts: [{ ...m.get(NA), parent: B, x: 100, y: 100 }] })
		assert.equal(sum.reordered, true)
		assert.ok(m.compareOrder(NA, B) > 0)
		assert.ok(m.compareOrder(NA, SA) > 0, 'above the content of A now')
	})
})

describe('job 658 AK2: inside a frame the same rule', () => {
	test('inner frames with their content by z, the loose content of the frame above them; the ancestor below all', () => {
		const m = new SceneModel()
		const P = id('P')
		const I1 = id('I1')
		const I2 = id('I2')
		const N1 = id('N1')
		const N2 = id('N2')
		const NP = id('NP')
		m.load([
			frame(P, 0, 0, 2000, 2000, 'a0'),
			frame(I1, 100, 100, 600, 600, 'a1', {}, P),
			frame(I2, 400, 400, 600, 600, 'a2', {}, P),
			note(N1, 20, 20, 'z9', I1),
			note(N2, 20, 20, 'a0', I2),
			note(NP, 500, 500, 'a0', P),
		])
		assert.deepEqual(m.sortByOrder(m.ids()), [P, I1, N1, I2, N2, NP])
		total(m, m.ids())
	})

	test('frames in frames (job 290): a nested frame above its container whatever the keys say', () => {
		const m = new SceneModel()
		const O = id('O')
		const I = id('I')
		m.load([frame(O, 0, 0, 1000, 1000, 'z9'), frame(I, 10, 10, 100, 100, 'a0', {}, O)])
		assert.ok(m.compareOrder(I, O) > 0)
	})
})

describe('job 658 AK3: the inside of a frame covers what lies below it', () => {
	for (const kind of ['frame', 'lanes']) {
		for (const scale of [0.5, 1, 2]) {
			for (const touch of [false, true]) {
				test(`${kind}, zoom ${scale}, ${touch ? 'finger' : 'mouse'}`, () => {
					const m = board(kind)
					const tol = touch ? TOUCH_HIT_PX / 2 / scale : 4 / scale
					const opts = { edgeWorld: 8 / scale, scale }
					const ofB = new Set([B, ...m.descendantsOf(B)])
					// on NA, under B's inside (NB ends at x 740: a finger at zoom 0.5 may take it, it lies above)
					const hit = m.hitTest(780, 580, tol, opts)
					assert.ok(hit === null || ofB.has(hit), 'nothing of A: ' + hit)
					// B's own note
					assert.equal(m.hitTest(640, 460, tol, opts), NB)
					// A's shape outside B
					assert.equal(m.hitTest(780, 150, tol, opts), SA)
					// the loose note
					assert.equal(m.hitTest(1700, 1300, tol, opts), L)
				})
			}
		}
	}

	test('B\'s border and title band hit B', () => {
		const m = board()
		assert.equal(m.hitTest(1200, 300, 0), B, 'top border')
		assert.equal(m.hitTest(1200, 290, 0), B, 'title band')
	})

	test('without B nothing is covered: NA is hit where B was', () => {
		const m = board()
		assert.equal(m.hitTest(780, 580, 0), null)
		m.apply({ removes: [B, NB, XB] })
		assert.equal(m.hitTest(780, 580, 0), NA)
	})

	test('an accept that leaves out frames still does not reach through them', () => {
		const m = board()
		assert.equal(m.hitTest(780, 580, 0, { accept: (x) => m.get(x).t !== 'frame' }), null)
	})
})

describe('job 658 AK9: cost', () => {
	test('3000 items in 30 frames (5 nested) sort at most twice as slow as the flat order of before', () => {
		const items = []
		const fid = (i) => id('F' + String(i).padStart(3, '0'))
		for (let i = 0; i < 30; i++) {
			const parent = i >= 25 ? fid(i - 25) : null
			items.push(frame(fid(i), (i % 6) * 900, Math.floor(i / 6) * 900, 1200, 1200, 'a' + String.fromCharCode(48 + (i % 10)) + i, {}, parent))
		}
		for (let n = 0; n < 2970; n++) {
			const z = 'i' + n.toString(36).padStart(3, '0')
			items.push(note(id('N' + n.toString(36).padStart(4, '0')), (n % 50) * 20, Math.floor(n / 50) * 20, z, n % 7 === 0 ? null : fid(n % 30)))
		}
		const m = new SceneModel()
		m.load(items)
		const byId = new Map(items.map((x) => [x.id, x]))
		// the order of before: layer rank, then z and id over the whole board
		const flat = (a, b) => {
			const x = byId.get(a)
			const y = byId.get(b)
			return cmpOrder({ rank: layerRank(x.t), z: x.z, id: a }, { rank: layerRank(y.t), z: y.z, id: b })
		}
		const ids = [...m.ids()]
		assert.equal(ids.length, 3000)
		const time = (fn) => {
			const t = []
			for (let i = 0; i < 5; i++) {
				const s = performance.now()
				fn()
				t.push(performance.now() - s)
			}
			return t.reduce((p, q) => p + q, 0) / t.length
		}
		// warm up both
		m.sortByOrder(ids)
		;[...ids].sort(flat)
		const now = time(() => m.sortByOrder(ids))
		const before = time(() => [...ids].sort(flat))
		assert.ok(now <= 2 * before + 5, `tree order ${now.toFixed(1)} ms, flat ${before.toFixed(1)} ms`)
	})
})

describe('job 662: blockOf is the innermost frame', () => {
	const I = id('I662')
	const NI = id('NI662')
	const NO = id('NO662')
	const m = new SceneModel()
	m.load([
		frame(A, 0, 0, 1000, 800, 'a0'),
		frame(I, 20, 40, 400, 300, 'a0', {}, A),
		note(NI, 40, 60, 'a0', I),
		note(NA, 600, 60, 'a1', A),
		note(L, 2000, 0, 'a0', null),
		frame(NO, 3000, 0, 400, 300, 'a0', {}, id('GONE')),
	])
	test('a frame is its own block, inner or not', () => {
		assert.equal(m.blockOf(A), A)
		assert.equal(m.blockOf(I), I)
		assert.equal(m.blockOf(NO), NO, 'also with a parent the model does not hold')
	})
	test('an item is the block of the frame it lies in directly', () => {
		assert.equal(m.blockOf(NI), I)
		assert.equal(m.blockOf(NA), A)
	})
	test('a loose item of the top level has none', () => {
		assert.equal(m.blockOf(L), null)
	})
	test('the items of one block follow each other in the order', () => {
		const order = m.sortByOrder([A, I, NI, NA, L, NO])
		const runs = order.map((x) => m.blockOf(x)).filter((k, i, all) => i === 0 || all[i - 1] !== k)
		assert.equal(new Set(runs.filter((k) => k !== A)).size, runs.filter((k) => k !== A).length, 'no block but A split: ' + runs.join(' '))
	})
})
