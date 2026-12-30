/**
 * SPDX-FileCopyrightText: 2026 hotochan123
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
/*
 * Factory job 624: a finger (or pen) on a neighbour of the selection hits
 * the neighbour, not a handle, border or button that only the finger's
 * tolerance brings there. The real SceneManager and InputController on the
 * fake DOM, at zoom 0.5, 1 and 2. For every handle of a selection a small note
 * is put PAST px beyond it, outside the handle as drawn: a tap on the note
 * selects it. On the handle itself, on empty canvas, on a locked item and
 * on the selected item the handle wins as before.
 */
import { test, describe, afterEach } from 'node:test'
import assert from 'node:assert/strict'
import { dispatch } from './fakeDom.mjs'
import { note, setupScene, shapeItem, textItem } from './sceneHarness.mjs'
import { labelHull } from '../../../src/model/labelSide.js'
import { HANDLE_TOUCH_PX, MM_COLORS, REACT_BAND, REACT_GAP, REACT_H } from '../../../src/model/tokens.js'
import { mindmapLayout } from '../../../src/model/mindmap.js'
import { isStructPlus, onStructPlus } from '../../../src/scene/nodes/plusButton.js'

const S = '01JA0000000000000000000001'
const N = '01JA0000000000000000000002'
const A = '01JA0000000000000000000003'
const ME = 'a1b2c3d4e5f60718'
const ZOOMS = [0.5, 1, 2]
/** Screen px from a handle's centre to the point of the tap: off the handle as drawn, within the finger's 22. */
const PAST = 16
const DIRS = [0, 1, 2, 3, 4, 5, 6, 7].map((i) => [Math.cos(i * Math.PI / 4), Math.sin(i * Math.PI / 4)])

let h = null
afterEach(() => {
	h?.restore()
	h = null
})

const keys = (p, n) => Array.from({ length: n }, (_, i) => p + '0000000' + (i + 1))
const C = keys('c', 3)
const R = keys('r', 3)
const L = keys('l', 3)
const table = { id: S, t: 'table', x: 300, y: 300, w: 480, h: 108, r: 0, z: 'a5', parent: null, data: { cols: Object.fromEntries(C.map((k, i) => [k, { o: 'i' + i, w: 160 }])), rows: Object.fromEntries(R.map((k, i) => [k, { o: 'i' + i }])), cells: {} }, style: {} }
const laned = {
	id: S, t: 'frame', x: 300, y: 300, w: 600, h: 356, r: 0, z: 'a0', parent: null, style: { fill: '#ffffff' },
	data: { title: 'Prozess', lanes: Object.fromEntries(L.map((k, i) => [k, { o: 'i' + i, h: 100, t: 'Lane ' + i }])), cols: { [C[0]]: { o: 'i0', w: 200, t: 'P1' }, [C[1]]: { o: 'i1', w: 240 } } },
}
const ROOT = 'n00000000'
const MA = 'n10000000'
const MB = 'n20000000'
function mindmap(style = {}) {
	const nodes = { b0: { [ROOT]: { o: 'i0' } }, b1: { [MA]: { o: 'i0', p: ROOT, c: MM_COLORS[0] } }, b2: { [MB]: { o: 'i1', p: ROOT } }, b3: { n30000000: { o: 'i0', p: MA } } }
	const texts = { b0: { [ROOT]: 'Thema' }, b1: { [MA]: 'Alpha' }, b2: { [MB]: 'Beta' }, b3: { n30000000: 'a1' } }
	const it = { id: S, t: 'mindmap', x: 300, y: 300, w: 0, h: 0, r: 0, z: 'a5', parent: null, data: { nodes, texts }, style }
	const l = mindmapLayout(it)
	return { ...it, w: l.w, h: l.h }
}

/**
 * A scene at a zoom, S selected (a mind map with node `focus` focused by a mouse click).
 *
 * @param {object[]} items WireItems
 * @param {number} scale zoom
 * @param {string|null} [focus] node
 */
function show(items, scale, focus = null) {
	h?.restore()
	h = setupScene(items)
	// as in the app: the selected note shows its reaction button
	h.scene.setReactions({ canReact: true, me: ME, touch: true })
	h.scene.setCamera({ x: 0, y: 0, scale })
	h.frame()
	if (focus !== null) {
		const n = h.scene.stats().mindmaps[0].nodes.find((e) => e.key === focus)
		tap({ x: (n.x + n.w / 2) * scale, y: (n.y + n.h / 2) * scale }, 'mouse')
		assert.equal(h.scene.stats().mindmaps[0].focus, focus)
	} else {
		h.scene.setSelection([S])
		h.frame()
	}
	h.log.length = 0
}

/** A tap at a container point. */
function tap(p, pointerType = 'touch') {
	h.pointer('pointerdown', p.x, p.y, { pointerType, pointerId: 7 })
	h.pointer('pointerup', p.x, p.y, { pointerType, pointerId: 7 })
	h.frame()
}

/** A small note with the container point p in its middle. */
const noteAt = (p, scale, o = {}) => note(N, { x: (p.x - 4) / scale, y: (p.y - 4) / scale, w: 8 / scale, h: 8 / scale, z: 'a9', ...o })

/**
 * Taps on a neighbour beside every handle of S.
 *
 * @param {object} item S
 * @param {{focus?: string, types?: string[], z?: string, only?: RegExp}} [o] options
 * @return {Set<string>} the handles tried
 */
function around(item, { focus = null, types = ['touch'], z = 'a9', only = /./ } = {}) {
	const tried = new Set()
	for (const scale of ZOOMS) {
		show([item], scale, focus)
		const handles = h.scene.handles()
		for (const at of handles.filter((x) => only.test(x.name))) {
			show([item], scale, focus)
			// a point off every drawn handle and off S itself
			const p = DIRS.map(([dx, dy]) => ({ x: at.x + dx * PAST, y: at.y + dy * PAST }))
				.find((q) => h.model.hitTest(q.x / scale, q.y / scale, 0, { hollow: true }) === null &&
					!(q.x / scale > item.x && q.x / scale < item.x + item.w && q.y / scale > item.y && q.y / scale < item.y + item.h && item.t !== 'mindmap') &&
					handles.every((x) => Math.hypot(x.x - q.x, x.y - q.y) > 9 && !(isStructPlus(x.name) && onStructPlus(x.name, q.x - x.x, q.y - x.y))))
			if (!p) continue
			for (const type of types) {
				const where = `${item.t} ${at.name} at ${scale}, ${type}`
				show([item, noteAt(p, scale, { z })], scale, focus)
				tap(p, type)
				assert.deepEqual(h.scene.getSelection(), [N], where + ': the note is selected')
				assert.deepEqual(h.intents(), [], where + ': nothing else happens')
			}
			tried.add(at.name.replace(/:.*/, ''))
		}
	}
	return tried
}

describe('job 624: a tap on a neighbour beside a handle selects the neighbour', () => {
	test('AK1, AK7: corners, rotation and connection points of a note, a shape and a text, finger and pen, the neighbour above or below', () => {
		for (const z of ['a0', 'a9']) {
			const t = around(note(S, { x: 300, y: 300, z: 'a5' }), { types: ['touch', 'pen'], z })
			for (const n of ['tl', 'tr', 'bl', 'br', 'plus-t', 'plus-r', 'plus-b', 'plus-l']) assert.ok(t.has(n), n)
			assert.ok(around(shapeItem(S, { x: 300, y: 300, z: 'a5' }), { z }).has('rot'))
			assert.ok(around(textItem(S, { x: 300, y: 300, z: 'a5' }), { z }).has('l'))
		}
	})

	test('AK3: "+" and "⋮" of a focused mind map node', () => {
		const t = around(mindmap(), { focus: MA })
		for (const n of ['mm-child', 'mm-sibling', 'spot-node']) assert.ok(t.has(n), n + ' in ' + [...t])
		around(mindmap({ layout: 'org' }), { focus: MA })
	})

	test('AK4: "+" and "⋮" of a table and of a frame with lanes', () => {
		const t = around(table)
		for (const n of ['table-col', 'table-row', 'spot-row', 'spot-col']) assert.ok(t.has(n), n + ' in ' + [...t])
		const f = around(laned)
		for (const n of ['lane-add', 'col-add', 'spot-lane']) assert.ok(f.has(n), n + ' in ' + [...f])
	})

	test('a connector end: a tap into the shape it ends at, off the end itself, selects the shape', () => {
		const line = { id: S, t: 'connector', x: 0, y: 0, w: 0, h: 0, r: 0, z: 'b0', parent: null, data: { start: { item: A, ax: 1, ay: 0.5 }, end: { x: 600, y: 360 } }, style: { route: 'straight' } }
		for (const scale of ZOOMS) {
			show([shapeItem(A, { x: 200, y: 300 }), line], scale)
			const at = h.scene.handles().find((x) => x.name === 'start')
			// beyond the line's tolerance and within it
			for (const [dx, dy] of [[-14, 12], [-10, 2]]) {
				show([shapeItem(A, { x: 200, y: 300 }), line], scale)
				tap({ x: at.x + dx, y: at.y + dy })
				assert.deepEqual(h.scene.getSelection(), [A], `${dx} at zoom ${scale}`)
			}
			// a drag on the end itself and beside it outside the shape still moves the end
			for (const dx of [-4, 14]) {
				show([shapeItem(A, { x: 200, y: 300 }), line], scale)
				const p = { x: at.x + dx, y: at.y }
				h.pointer('pointerdown', p.x, p.y, { pointerType: 'touch', pointerId: 7 })
				for (const d of [20, 40]) h.pointer('pointermove', p.x + d, p.y + 2 * d, { pointerType: 'touch', pointerId: 7 })
				h.frame()
				h.pointer('pointerup', p.x + 40, p.y + 80, { pointerType: 'touch', pointerId: 7 })
				h.frame()
				assert.deepEqual(h.intents().map((e) => e.type), ['retarget'], `end ${dx} at ${scale}`)
			}
		}
	})

	test('AK2: the label of a neighbour within the radius of a corner', () => {
		const gw = shapeItem(N, { x: 0, y: 0, w: 50, h: 50, z: 'a9', data: { kind: 'bpmnExclusive', text: 'Genehmigt?' } })
		const r = labelHull(gw, gw)
		for (const scale of ZOOMS) {
			show([note(S, { x: 300, y: 300 })], scale)
			const at = h.scene.handles().find((x) => x.name === 'bl')
			// the label's right edge 10 px left of the corner, its middle at the corner's height
			const it = { ...gw, x: (at.x - 10) / scale - r[2], y: at.y / scale - (r[1] + r[3]) / 2 }
			show([note(S, { x: 300, y: 300 }), it], scale)
			tap({ x: at.x - 13, y: at.y })
			assert.deepEqual(h.scene.getSelection(), [N], 'zoom ' + scale)
			assert.deepEqual(h.intents(), [])
		}
	})

	test('the child of a selected frame in its corner is a neighbour too', () => {
		for (const scale of ZOOMS) {
			const f = { id: S, t: 'frame', x: 300, y: 300, w: 400, h: 300, r: 0, z: 'a0', parent: null, data: { title: 'F' }, style: {} }
			show([f, note(N, { x: 10 / scale, y: 10 / scale, w: 60, h: 60, parent: S })], scale)
			const at = h.scene.handles().find((x) => x.name === 'tl')
			tap({ x: 300 * scale + 12, y: 300 * scale + 12 })
			assert.ok(Math.hypot(at.x - 300 * scale - 12, at.y - 300 * scale - 12) > 8)
			assert.deepEqual(h.scene.getSelection(), [N], 'zoom ' + scale)
		}
	})
})

describe('job 624: tolerances, borders and buttons of the selection yield too', () => {
	test('AK3: a note beside the fold dot of the selected map; another node of the map takes the focus', () => {
		let tried = 0
		for (const scale of ZOOMS) {
			show([mindmap()], scale, MB)
			const dot = h.scene.stats().mindmaps[0].nodes.find((n) => n.key === MA).dot
			assert.ok(dot)
			// above and below the map
			for (const z of ['a0', 'a9']) {
				for (const [dx, dy] of DIRS) {
					const p = { x: dot.x * scale + dx * (7 * scale + 8), y: dot.y * scale + dy * (7 * scale + 8) }
					show([mindmap()], scale, MB)
					if (h.model.hitTest(p.x / scale, p.y / scale, 0) !== null) continue
					show([mindmap(), noteAt(p, scale, { z })], scale, MB)
					tap(p)
					assert.deepEqual(h.scene.getSelection(), [N], `${dx} ${dy} ${z} at ${scale}`)
					assert.deepEqual(h.intents('mmFold'), [])
					tried++
				}
			}
			show([mindmap()], scale, MB)
			const a = h.scene.stats().mindmaps[0].nodes.find((n) => n.key === MA)
			for (const [fx, fy] of [[0.5, 0.5], [0.5, 0.95], [0.95, 0.5], [0.1, 0.1]]) {
				show([mindmap()], scale, MB)
				tap({ x: (a.x + a.w * fx) * scale, y: (a.y + a.h * fy) * scale })
				assert.equal(h.scene.stats().mindmaps[0].focus, MA, `${fx} ${fy} at ${scale}`)
				assert.deepEqual(h.intents(), [])
			}
		}
		assert.ok(tried >= 6, tried + ' points beside the dot')
	})

	test('AK4: a note on a column border of the selected table, beside its outer edge and on a lane border', () => {
		for (const scale of ZOOMS) {
			for (const [item, x, y] of [[table, 460, 354], [table, 780 + 8 / scale, 354], [laned, 600, 300 + 156 + 6 / scale]]) {
				for (const dx of [0, 30]) {
					show([item, noteAt({ x: x * scale, y: y * scale }, scale)], scale)
					h.pointer('pointerdown', x * scale, y * scale, { pointerType: 'touch', pointerId: 7 })
					if (dx === 0) h.pointer('pointerup', x * scale, y * scale, { pointerType: 'touch', pointerId: 7 })
					h.frame()
					if (dx === 0) assert.deepEqual(h.scene.getSelection(), [N], `${item.t} at ${scale}`)
					assert.deepEqual(h.intents(), [])
				}
			}
		}
	})

	test('AK5: a note beside "+ Row" of a selected plan and beside "later ›" of a selected chronology', () => {
		const plan = { id: S, t: 'frame', x: 100, y: 100, w: 176 + 480, h: 64 + 80, r: 0, z: 'a5', parent: null, data: { title: 'Plan', lanes: { [L[0]]: { o: 'i0', h: 80, t: 'Row' } }, tl: { start: '2027-01-04', unit: 'week', v: 2 } }, style: { fill: '#ffffff' } }
		const chrono = { id: S, t: 'frame', x: 100, y: 100, w: 480, h: 360, r: 0, z: 'a5', parent: null, data: { title: 'H', ch: { start: '2016', unit: 'year', scale: 'even' } }, style: { fill: '#ffffff' } }
		let pills = 0
		for (const scale of ZOOMS) {
			for (const z of ['a0', 'a9']) {
				// right below the footer (44 high), within a finger's 44 px at zoom 0.5; also right of the plan's edge
				for (const p of [{ x: 130 * scale, y: (244 + 44) * scale + 5 }, { x: 110 * scale, y: (244 + 44) * scale + 5 }]) {
					show([plan, noteAt(p, scale, { z })], scale)
					tap(p)
					assert.deepEqual(h.scene.getSelection(), [N], `+ Row ${z} at ${scale}`)
					assert.deepEqual(h.intents('laneAdd'), [])
				}
				show([chrono], scale)
				const b = h.scene.stats().chronoUi.ends.right
				if (b.h * scale < 40) {
					const p = { x: (b.x + b.w / 2) * scale, y: (b.y + b.h) * scale + 5 }
					show([chrono, noteAt(p, scale, { z, h: 60 / scale })], scale)
					tap(p)
					assert.deepEqual(h.scene.getSelection(), [N], `later ${z} at ${scale}`)
					assert.deepEqual(h.intents('chExtend'), [])
					// on the button itself the button wins
					tap({ x: 0, y: 0 })
					h.scene.setSelection([S])
					h.frame()
					tap({ x: p.x, y: (b.y + b.h / 2) * scale })
					assert.equal(h.intents('chExtend').length, 1, `later itself ${z} at ${scale}`)
					pills++
				}
			}
		}
		assert.ok(pills >= 2, pills + ' times beside "later ›"')
	})

	test('a bar beside the handle of the selected bar: a finger tap selects it, also once a pen was seen', () => {
		const plan = { id: A, t: 'frame', x: 100, y: 100, w: 176 + 960, h: 64 + 160, r: 0, z: 'a0', parent: null, data: { title: 'Plan', lanes: { [L[0]]: { o: 'i0', h: 80, t: 'Row' }, [L[1]]: { o: 'i1', h: 80, t: 'Row' } }, tl: { start: '2027-01-04', unit: 'week', v: 2 } }, style: { fill: '#ffffff' } }
		const bar = (id, x) => ({ id, t: 'shape', x, y: 80, w: 160, h: 48, r: 0, z: 'b' + id.at(-1), parent: A, data: { kind: 'tlBar', text: id }, style: {} })
		for (const pen of [false, true]) {
			for (const scale of ZOOMS) {
				show([plan, bar(S, 176), bar(N, 176 + 160 + 2 / scale)], scale)
				if (pen) h.pointer('pointermove', 5, 5, { pointerType: 'pen' })
				const at = h.scene.handles().find((x) => x.name === 'r')
				tap({ x: at.x + 12, y: at.y })
				assert.deepEqual(h.scene.getSelection(), [N], `pen seen ${pen} at ${scale}`)
			}
		}
	})

	test('round 3: the axis of its own plan, right above a bar in the first row, is no neighbour: the bar\'s "+" wins, the plan stays', () => {
		const plan = { id: A, t: 'frame', x: 100, y: 100, w: 176 + 960, h: 64 + 160, r: 0, z: 'a0', parent: null, data: { title: 'Plan', lanes: { [L[0]]: { o: 'i0', h: 80, t: 'Row' }, [L[1]]: { o: 'i1', h: 80, t: 'Row' } }, tl: { start: '2027-01-04', unit: 'week', v: 2 } }, style: { fill: '#ffffff' } }
		const bar = { id: S, t: 'shape', x: 256, y: 80, w: 160, h: 48, r: 0, z: 'b1', parent: A, data: { kind: 'tlBar', text: 'x' }, style: {} }
		// at zoom 2 the axis lies beyond the finger's radius
		for (const scale of [0.5, 1]) {
			show([plan, bar], scale)
			const at = h.scene.handles().find((x) => x.name === 'plus-t')
			const p = { x: at.x + 5, y: Math.min(at.y - 9, 160 * scale) }
			h.pointer('pointerdown', p.x, p.y, { pointerType: 'touch', pointerId: 7 })
			for (const d of [20, 40]) h.pointer('pointermove', p.x + d, p.y + d, { pointerType: 'touch', pointerId: 7 })
			h.frame()
			h.pointer('pointerup', p.x + 40, p.y + 40, { pointerType: 'touch', pointerId: 7 })
			h.frame()
			assert.deepEqual(h.intents('move'), [], 'zoom ' + scale)
			assert.deepEqual(h.scene.getSelection(), [S], 'zoom ' + scale)
		}
	})

	test('a pen\'s right press beside a handle opens the menu of the neighbour', () => {
		const scale = 1
		show([note(S, { x: 300, y: 300 })], scale)
		const at = h.scene.handles().find((x) => x.name === 'br')
		const p = { x: at.x + PAST, y: at.y }
		show([note(S, { x: 300, y: 300 }), noteAt(p, scale)], scale)
		h.pointer('pointerdown', p.x, p.y, { button: 2, pointerType: 'pen' })
		h.pointer('pointerup', p.x, p.y, { button: 2, pointerType: 'pen' })
		dispatch(h.container, 'contextmenu', { clientX: p.x, clientY: p.y, button: 2, pointerType: 'pen' })
		assert.equal(h.intents('contextMenu')[0]?.id, N)
	})
})

describe('job 624 round 5: a selected pen stroke or free line on a note or a filled shape keeps its tolerance', () => {
	/** From (250, 380) to (250 + dx, 380 + dy) */
	const ink = (dx, dy) => ({ id: S, t: 'pen', x: 250, y: 380, w: dx, h: Math.max(dy, 4), r: 0, z: 'b0', parent: null, data: { kind: 'pen', points: [0, 0, dx / 2, dy / 2, dx, dy] }, style: { stroke: '#c43e45', strokeWidth: 4 } })
	const line = (dx, dy) => ({ id: S, t: 'connector', x: 0, y: 0, w: 0, h: 0, r: 0, z: 'b0', parent: null, data: { start: { x: 250, y: 380 }, end: { x: 250 + dx, y: 380 + dy } }, style: { route: 'straight' } })
	const big = { x: 200, y: 200, w: 500, h: 500, z: 'a0' }
	const drag = (p, type) => {
		h.pointer('pointerdown', p.x, p.y, { pointerType: type, pointerId: 7 })
		for (const d of [20, 40]) h.pointer('pointermove', p.x + d, p.y + d, { pointerType: type, pointerId: 7 })
		h.frame()
		h.pointer('pointerup', p.x + 40, p.y + 40, { pointerType: type, pointerId: 7 })
		h.frame()
	}

	test('a drag beside its middle moves it, not the item below; a second tap there keeps the selection', () => {
		for (const scale of ZOOMS) {
			for (const below of [note(N, big), shapeItem(N, { ...big, style: { fill: '#ffffff', stroke: '#1a1a1a', strokeWidth: 2 } })]) {
				for (const make of [ink, line]) {
					for (const [dx, dy] of [[400, 0], [400, 200]]) {
						const len = Math.hypot(dx, dy)
						// a pen's own tolerance is 4 px plus half the line, a finger's 12 px
						for (const [type, offs] of [['touch', [3, 5, 7, 10]], ['pen', scale === 0.5 ? [3] : [3, 4.5]]]) {
							for (const off of offs.flatMap((o) => [o, -o])) {
								const p = { x: (250 + dx / 2) * scale - dy / len * off, y: (380 + dy / 2) * scale + dx / len * off }
								const where = `${make.name} ${dy} on ${below.t}, ${off} px at ${scale}, ${type}`
								show([below, make(dx, dy)], scale)
								drag(p, type)
								assert.deepEqual(h.scene.getSelection(), [S], where)
								const moves = h.intents()
								assert.equal(moves.length, 1, where + JSON.stringify(moves))
								assert.ok(JSON.stringify(moves).includes(S) && !JSON.stringify(moves).includes(N), where + JSON.stringify(moves))
								// the first tap and the second one at the same spot
								show([below, make(dx, dy)], scale)
								tap(p, type)
								assert.deepEqual(h.scene.getSelection(), [S], where + ': first tap')
								tap(p, type)
								assert.deepEqual(h.scene.getSelection(), [S], where + ': second tap')
							}
						}
					}
				}
			}
		}
	})

	test('within a finger of a free end, off the end itself, the item below wins; beyond its reach the line', () => {
		for (const scale of ZOOMS) {
			for (const [along, want] of [[HANDLE_TOUCH_PX - 5, N], [HANDLE_TOUCH_PX + 3, S]]) {
				for (const x of [250 * scale + along, 650 * scale - along]) {
					show([note(N, big), line(400, 0)], scale)
					tap({ x, y: 380 * scale + 8 })
					assert.deepEqual(h.scene.getSelection(), [want], `${x} at ${scale}`)
				}
			}
		}
	})

	test('beside a stroke, beyond its line, its gap yields to the note', () => {
		for (const scale of ZOOMS) {
			show([note(N, big), ink(400, 0)], scale)
			tap({ x: 450 * scale, y: 380 * scale - 12 - 2 * scale - 1.5 })
			assert.deepEqual(h.scene.getSelection(), [N], 'zoom ' + scale)
		}
	})
})

describe('job 624 round 1: the reaction row of the selected note', () => {
	const pills = { text: 'S', react: { [`p${ME}`]: { e: '1f44d', n: 'Vic' } } }
	test('a tap on a shape or text right below it, also within the row\'s tolerance, selects that item: no picker, no reaction taken back', () => {
		let near = 0
		for (const scale of ZOOMS) {
			for (const data of [{ text: 'S' }, pills]) {
				for (const make of [shapeItem, textItem]) {
					for (const type of ['touch', 'pen']) {
						const S1 = note(S, { x: 200, y: 200, data })
						const below = make(N, { x: 200, y: 400 + REACT_BAND + 1, w: 200, h: 120, z: 'a0', style: make === shapeItem ? { fill: '#ffffff', stroke: '#1a1a1a', strokeWidth: 2 } : { fontSize: 24 } })
						for (const dx of [4, 14, 30, 60]) {
							for (const dy of [2, 5, 9]) {
								show([S1, below], scale)
								const p = { x: 200 * scale + dx, y: (400 + REACT_BAND + 1) * scale + dy }
								const on = h.scene.handles().some((x) => Math.hypot(x.x - p.x, x.y - p.y) <= 8)
								if (on) continue
								tap(p, type)
								const where = `${dx} ${dy} at ${scale}, ${type}, ${make.name}, ${Object.keys(data)}`
								assert.deepEqual(h.scene.getSelection(), [N], where)
								assert.deepEqual(h.intents(), [], where)
								near++
							}
						}
					}
				}
			}
		}
		assert.ok(near > 200, near + ' taps')
	})

	test('on the button itself, over the shape, and within its tolerance on empty canvas the picker opens', () => {
		for (const [dy, items] of [[0, [shapeItem(N, { x: 0, y: 0, w: 900, h: 900, z: 'a0' })]], [REACT_H / 2 + 6, []]]) {
			show([note(S, { x: 200, y: 200 }), ...items], 1)
			tap({ x: 200 + 18, y: 400 + REACT_GAP + REACT_H / 2 + dy })
			assert.deepEqual(h.scene.getSelection(), [S])
			assert.equal(h.intents().length, 1, JSON.stringify(h.intents()))
		}
	})
})

describe('job 624 AK6: the handle still wins', () => {
	/** A finger drag from p; @return {number} transforms ended with an intent */
	const resizes = (p) => {
		h.pointer('pointerdown', p.x, p.y, { pointerType: 'touch', pointerId: 7 })
		for (const d of [15, 30, 45]) {
			h.pointer('pointermove', p.x + d, p.y + d, { pointerType: 'touch', pointerId: 7 })
			h.frame()
		}
		h.pointer('pointerup', p.x + 45, p.y + 45, { pointerType: 'touch', pointerId: 7 })
		h.frame()
		return h.log.filter((e) => e[0] === 'onActivity' && e[1].kind === 'transform' && e[1].active).length
	}
	const S1 = note(S, { x: 200, y: 200 })

	test('on the handle over a neighbour, on empty canvas within the radius, over a locked item, inside the selected item', () => {
		for (const scale of ZOOMS) {
			show([S1], scale)
			const hs = h.scene.handles()
			const big = shapeItem(N, { x: 0, y: 0, w: 2000, h: 2000, z: 'a0' })
			for (const [items, name, dx, dy, where] of [
				[[S1, big], 'br', 5, 4, 'the handle itself over a shape below'],
				[[S1], 'br', 13, 12, 'empty canvas'],
				[[S1, { ...big, lock: { by: 'u1', at: 1 } }], 'br', 13, 12, 'a locked item below'],
				[[S1, big], 'tr', -13, 12, 'inside the selected note'],
			]) {
				show(items, scale)
				const at = hs.find((x) => x.name === name)
				assert.equal(resizes({ x: at.x + dx, y: at.y + dy }), 1, `${where} at ${scale}`)
				assert.deepEqual(h.scene.getSelection(), [S])
			}
		}
	})

	test('a connection point in the gap between two notes opens a neighbour; off it beyond the radius nothing does', () => {
		for (const scale of ZOOMS) {
			show([S1, note(N, { x: 400 + 10 / scale, y: 200 })], scale)
			const at = h.scene.handles().find((x) => x.name === 'plus-r')
			tap(at)
			assert.deepEqual(h.scene.getSelection(), [S], 'zoom ' + scale)
			assert.equal(h.intents().length, 1, 'zoom ' + scale)
			tap({ x: at.x + HANDLE_TOUCH_PX - 4, y: at.y })
			assert.deepEqual(h.scene.getSelection(), [N])
		}
	})

	test('round 2: empty canvas beside the line of a frame or of a shape without fill around the note: the handle wins; the frame\'s tab wins over it', () => {
		const F1 = { id: N, t: 'frame', x: 100, y: 100, r: 0, z: 'a0', parent: null, data: { title: 'Frame' }, style: { fill: '#ffffff' } }
		const open = shapeItem(N, { x: 100, y: 100, z: 'a0', style: { fill: '#ffffff', fillOpacity: 0, stroke: '#1a1a1a', strokeWidth: 2 } })
		for (const scale of ZOOMS) {
			// the note ends 16 px before the right line; the points lie 5 px inside and 5 px outside of it
			const line = (400 + 16 / scale) * scale
			for (const outer of [F1, open]) {
				const around1 = { ...outer, w: 300 + 16 / scale, h: 420 }
				for (const x of [line - 5, line + 5]) {
					show([around1, S1], scale)
					const tr = h.scene.handles().find((e) => e.name === 'tr')
					assert.equal(resizes({ x, y: tr.y - 12 }), 1, `${outer.t} tr at ${scale}`)
					assert.deepEqual(h.intents('move'), [])
					for (const type of ['touch', 'pen']) {
						show([around1, S1], scale)
						const plus = h.scene.handles().find((e) => e.name === 'plus-r')
						tap({ x, y: plus.y + 12 }, type)
						assert.deepEqual(h.intents().map((e) => e.type), ['neighbour'], `${outer.t} plus-r at ${scale}, ${type}`)
						assert.deepEqual(h.scene.getSelection(), [S])
					}
				}
			}
			// the note right below the tab of the frame
			const top = { ...F1, x: 200, y: 200 - 6 / scale, w: 600, h: 500 }
			show([top, S1], scale)
			const tl = h.scene.handles().find((e) => e.name === 'tl')
			tap({ x: tl.x + 14, y: tl.y - 12 })
			assert.deepEqual(h.scene.getSelection(), [N], 'the tab at ' + scale)
		}
	})

	test('the word of the "+ Lane" pill: its ends hit too', () => {
		show([laned], 1)
		const at = h.scene.handles().find((x) => x.name === 'lane-add')
		tap({ x: at.x + 26, y: at.y })
		assert.equal(h.intents().length, 1, JSON.stringify(h.intents()))
	})
})
