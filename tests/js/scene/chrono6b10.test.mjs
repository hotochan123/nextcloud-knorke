/**
 * SPDX-FileCopyrightText: 2026 hotochan123
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
/*
 * Factory job 552 (design round 6b step 10: the list and the jump):
 * - AK1 the target under a point in the overview: the sign of a dense spot (its events), a magnifier (its events,
 *   not on the band), the tolerance of a pen and a finger, nothing at 45 %
 * - AK2 the list's rows: colour, title, date of the card, in the order of the line; the head is the sign's text
 * - AK3 the jump's camera: scale 1, the event's middle in the middle of the free part
 * - AK4 the list (ChronoList.vue): the head, one option per event, 300 wide, rows 30; ↓ ↓ Enter picks the second, Esc
 *   closes; its place stays inside the board
 * - AK5 the timing: 299 ms no list, 300 ms the list; leaving closes 300 ms later, coming back keeps it; a tap opens at
 *   once and stays (no flicker with a hovering pen); a camera change closes it
 * - AK6 the jump and back (BoardSession): 100 %, the event selected, the button; back: the camera of before, the
 *   button gone, the selection stays; a deleted event drops the button; viewers jump without a selection
 */
import { describe, test } from 'node:test'
import assert from 'node:assert/strict'
import { TODAY, germanHistory } from '../../../dev/e2e/fixtures/boards6b.mjs'
import { chronoViews, NO_CAT } from '../../../src/model/chronoView.js'
import { SPOT_TOL, spotAt, spotEntries } from '../../../src/model/chronoZoom.js'
import { ChronoListControl, LIST_CLOSE_MS, LIST_OPEN_MS, jumpCamera } from '../../../src/board/chronoList.js'
import { BoardSession } from '../../../src/board/BoardSession.js'
import { LIST_ROW, LIST_W, listHeight, listKey, listPlace } from '../../../src/components/chronoList.js'
import { useSfc } from '../shell/sfc.mjs'

function modelOf(items) {
	const map = new Map(items.map((i) => [i.id, i]))
	return { items, has: (id) => map.has(id), get: (id) => map.get(id), childrenOf: (id) => items.filter((i) => i.parent === id).map((i) => i.id), abs: (id) => ({ ...map.get(id), r: 0 }) }
}

function board(scale = 'even') {
	const b = germanHistory({ scale })
	const m = modelOf(b.items)
	const views = chronoViews(m, b.id, { today: TODAY, lang: 'de' })
	return { ...b, m, f: m.get(b.id), fv: views.items.get(b.id) }
}

const byTitle = (items, title) => items.find((i) => i.data?.kind === 'chEvent' && String(i.data.text ?? '').startsWith(title))

describe('job 552 AK1: the target under a point', () => {
	test('"Deutsche Geschichte" (even) fitted: the sign gives its events in the order of the line', () => {
		const { f, fv } = board('even')
		const s = 1360 / f.w
		assert.ok(s < 0.35)
		const sign = fv.overview(s).items.find((i) => i.kind === 'sign')
		assert.ok(sign, 'a sign')
		const t = spotAt(fv, s, sign.x + sign.w / 2, sign.y + sign.h / 2)
		assert.equal(t.kind, 'sign')
		assert.equal(t.text, sign.text)
		assert.equal(t.ids.length, 11)
		assert.match(t.text, /^1989–1990 · 11 events$/)
		const xs = t.ids.map((id) => fv.points.find((p) => p.id === id).x)
		assert.deepEqual(xs, [...xs].sort((a, b) => a - b))
		// beside it nothing; a pen or finger reaches it 9 px below
		assert.equal(spotAt(fv, s, sign.x - 30 / s, sign.y + sign.h / 2), null)
		const below = sign.y + sign.h + 9 / s
		assert.equal(spotAt(fv, s, sign.x + sign.w / 2, below), null)
		assert.equal(spotAt(fv, s, sign.x + sign.w / 2, below, SPOT_TOL / s)?.kind, 'sign')
		assert.ok(sign.h * s + 2 * SPOT_TOL >= 44, 'the target is at least 44 screen px high')
	})

	test('with magnifier: the magnifier above and below the line gives its events, the band and 45 % nothing', () => {
		const { f, fv, items } = board('lens')
		const s = 1360 / f.w
		const l = fv.lenses[0]
		assert.ok(l, 'a magnifier')
		const x = (l.x0 + l.x1) / 2
		// a point in the magnifier away from the sign (the bottom of the frame)
		const t = spotAt(fv, s, x, f.h - 4)
		assert.equal(t.kind, 'lens')
		const inLens = items.filter((i) => i.data?.kind === 'chEvent' && /^199[0]|^1989/.test(i.data.at)).map((i) => i.id)
		assert.deepEqual(new Set(t.ids), new Set(inLens))
		assert.match(t.text, /^1989–1990 · \d+ events$/)
		assert.equal(spotAt(fv, s, x, fv.lineY), null, 'the band of the line')
		assert.equal(spotAt(fv, 0.45, x, f.h - 4), null, 'the label step')
		assert.equal(spotAt(fv, 1, x, f.h - 4), null, 'the card step')
		assert.equal(spotAt(fv, s, l.x0 - 40 / s, f.h - 4), null, 'beside the magnifier')
	})
})

describe('job 552 AK2: the rows of the list', () => {
	test('colour, title and the date of the card, in the order of the line; unknown ids left out', () => {
		const { f, fv, items } = board('even')
		const s = 1360 / f.w
		const sign = fv.overview(s).items.find((i) => i.kind === 'sign')
		const rows = spotEntries(fv, [...sign.ids].reverse().concat(['gone']))
		assert.equal(rows.length, 11)
		const mont = rows.find((r) => r.title === 'Montagsdemo Leipzig')
		assert.ok(mont, rows.map((r) => r.title).join(' | '))
		const p = fv.points.find((q) => q.id === mont.id)
		assert.equal(mont.date, p.date)
		assert.equal(mont.colour, p.strong)
		assert.ok(/^#|^rgb/.test(mont.colour))
		const xs = rows.map((r) => fv.points.find((q) => q.id === r.id).x)
		assert.deepEqual(xs, [...xs].sort((a, b) => a - b))
		assert.ok(byTitle(items, 'Montagsdemo'))
		// an event without category: the grey
		const none = spotEntries({ points: [{ id: 'a', x: 0, at: '2000-01-01', title: 'A', date: '2000', strong: NO_CAT.strong }] }, ['a'])
		assert.equal(none[0].colour, '#6f6f6d')
	})
})

describe('job 552 AK3: the camera of the jump', () => {
	test('scale 1, the box\'s middle in the middle of the free part', () => {
		const box = { x: 1000, y: 200, w: 140, h: 64 }
		const c = jumpCamera(box, 1200, 800, { top: 100, left: 0, right: 200, bottom: 0 })
		assert.equal(c.scale, 1)
		// free part: x 0..1000, y 100..800 → middle (500, 450)
		assert.equal(box.x + box.w / 2 - c.x, 500)
		assert.equal(box.y + box.h / 2 - c.y, 450)
		const d = jumpCamera(box, 1200, 800)
		assert.deepEqual([box.x + 70 - d.x, box.y + 32 - d.y], [600, 400])
	})
})

describe('job 552 AK4: the list', () => {
	useSfc()
	const spot = {
		chrono: 'c', key: 'c|sign:a', kind: 'sign', text: '1989–1990 · 3 events',
		entries: [{ id: 'a', colour: '#c43e45', title: 'A <b>x</b>', date: '9. Okt.' }, { id: 'b', colour: '#00679e', title: 'B', date: '9. Nov.' }, { id: 'c', colour: '#6f6f6d', title: 'C', date: '3. Okt.' }],
		rect: { x: 400, y: 100, w: 160, h: 24 }, at: { x: 450, y: 110 },
	}

	test('rendered: the head, one option per event (text, never HTML), a listbox', async () => {
		const { createSSRApp } = await import('vue')
		const { renderToString } = await import('vue/server-renderer')
		const ChronoList = (await import('../../../src/components/ChronoList.vue')).default
		const html = await renderToString(createSSRApp(ChronoList, { spot }))
		assert.match(html, /role="listbox"/)
		assert.match(html, /aria-label="1989–1990 · 3 events"/)
		assert.equal((html.match(/role="option"/g) ?? []).length, 3)
		assert.match(html, /data-knorke-chlist-row="b"/)
		assert.match(html, /A &lt;b&gt;x&lt;\/b&gt;/)
		assert.match(html, /width:300px/)
	})

	test('keys: ↓ ↓ Enter picks the second row, ↑ stays at the first, Esc closes, other keys pass', () => {
		let hi = -1
		const press = (k) => {
			const r = listKey(hi, k, 3)
			if (r?.hi !== undefined) hi = r.hi
			return r
		}
		press('ArrowDown')
		press('ArrowDown')
		assert.deepEqual(press('Enter'), { pick: 1 })
		press('ArrowUp')
		press('ArrowUp')
		assert.equal(hi, 0)
		press('ArrowDown')
		press('ArrowDown')
		press('ArrowDown')
		assert.equal(hi, 2, 'the last row stays')
		assert.deepEqual(listKey(-1, 'Enter', 3), { pick: 0 })
		assert.deepEqual(listKey(1, 'Escape', 3), { close: true })
		assert.equal(listKey(1, 'a', 3), null)
		assert.equal(listKey(1, 'ArrowLeft', 3), null)
	})

	test('size and place: 300 wide, rows 30, below the sign, above when there is no room, inside the board', () => {
		assert.equal(LIST_W, 300)
		assert.equal(LIST_ROW, 30)
		assert.equal(listHeight(3, 800), 44 + 90 + 8)
		assert.equal(listHeight(200, 800), 784, 'it scrolls')
		const h = listHeight(3, 800)
		assert.deepEqual(listPlace(spot, h, { w: 1200, h: 800 }), { x: 330, y: 130 })
		const low = { ...spot, rect: { x: 400, y: 700, w: 160, h: 24 } }
		assert.equal(listPlace(low, h, { w: 1200, h: 800 }).y, 700 - 6 - h)
		const edge = { ...spot, rect: { x: 1150, y: 100, w: 40, h: 24 } }
		assert.equal(listPlace(edge, h, { w: 1200, h: 800 }).x, 1200 - 8 - 300)
		const lens = { ...spot, kind: 'lens', rect: { x: 0, y: 0, w: 600, h: 500 }, at: { x: 100, y: 50 } }
		assert.deepEqual(listPlace(lens, h, { w: 1200, h: 800 }), { x: 8, y: 62 })
		const tall = listHeight(200, 800)
		const p = listPlace(spot, tall, { w: 1200, h: 800 })
		assert.ok(p.y >= 8 && p.y + tall <= 792)
	})
})

/** Fake timers: run(ms) advances the clock. */
function clock() {
	let now = 0
	let seq = 0
	const timers = new Map()
	return {
		setTimer: (f, ms) => { timers.set(++seq, { at: now + ms, f }); return seq },
		clearTimer: (id) => { timers.delete(id) },
		run(ms) {
			const end = now + ms
			for (;;) {
				const next = [...timers.entries()].filter(([, t]) => t.at <= end).sort((a, b) => a[1].at - b[1].at)[0]
				if (!next) break
				timers.delete(next[0])
				now = next[1].at
				next[1].f()
			}
			now = end
		},
	}
}

describe('job 552 AK5: the timing of the list', () => {
	const A = { key: 'c|sign:a' }
	const B = { key: 'c|lens:1989' }

	test('a resting mouse: 299 ms nothing, 300 ms the list; leaving closes 300 ms later; coming back keeps it', () => {
		const k = clock()
		const shown = []
		const L = new ChronoListControl({ ...k, show: (s) => shown.push(s?.key ?? null) })
		assert.equal(LIST_OPEN_MS, 300)
		assert.equal(LIST_CLOSE_MS, 300)
		L.hover(A)
		k.run(299)
		assert.deepEqual(shown, [])
		k.run(1)
		assert.deepEqual(shown, [A.key])
		L.hover(A)
		// leaving: 200 ms later back on the target: stays
		L.hover(null)
		k.run(200)
		L.hover(A)
		k.run(500)
		assert.equal(L.spot?.key, A.key)
		// into the list and out of it: closes 300 ms after leaving it
		L.hover(null)
		L.enterList()
		k.run(1000)
		assert.equal(L.spot?.key, A.key, 'the pointer is in the list')
		L.leaveList()
		k.run(299)
		assert.equal(L.spot?.key, A.key)
		k.run(1)
		assert.equal(L.spot, null)
		assert.deepEqual(shown, [A.key, null])
	})

	test('leaving before 300 ms opens nothing; another target replaces the list after 300 ms', () => {
		const k = clock()
		const shown = []
		const L = new ChronoListControl({ ...k, show: (s) => shown.push(s?.key ?? null) })
		L.hover(A)
		k.run(200)
		L.hover(null)
		k.run(1000)
		assert.deepEqual(shown, [])
		L.hover(A)
		k.run(300)
		L.hover(B)
		k.run(299)
		assert.equal(L.spot.key, A.key)
		k.run(1)
		assert.equal(L.spot.key, B.key)
		assert.deepEqual(shown, [A.key, B.key])
	})

	test('a tap opens at once and stays when the pen leaves; a hovering pen and its tap give no flicker; close', () => {
		const k = clock()
		const shown = []
		const L = new ChronoListControl({ ...k, show: (s) => shown.push(s?.key ?? null) })
		L.tap(A)
		assert.deepEqual(shown, [A.key])
		L.hover(null)
		L.leaveList()
		k.run(2000)
		assert.equal(L.spot.key, A.key)
		L.close()
		assert.deepEqual(shown, [A.key, null])
		// the pen hovers 300 ms (the list opens), then taps the same sign: nothing closes in between
		L.hover(B)
		k.run(300)
		L.tap(B)
		L.hover(null)
		k.run(1000)
		assert.deepEqual(shown, [A.key, null, B.key])
		assert.equal(L.spot.key, B.key)
	})
})

/** A BoardSession's state for its chrono list methods, with a fake scene. */
function sessionOf({ edit = true } = {}) {
	const ev = { id: 'e1', x: 1000, y: 200, w: 140, h: 64 }
	const items = new Map([['e1', ev], ['ch', { id: 'ch', x: 0, y: 0, w: 5000, h: 500 }]])
	const scene = {
		cam: { x: -100, y: -50, scale: 0.2 },
		sel: [],
		back: false,
		getCamera() { return { ...this.cam } },
		getViewport() { return { x: this.cam.x, y: this.cam.y, w: 1200 / this.cam.scale, h: 800 / this.cam.scale } },
		followTo(c) { this.cam = { ...c }; return Promise.resolve(true) },
		setSelection(ids) { this.sel = [...ids] },
		getSelection() { return [...this.sel] },
		setChronoBack(on) { this.back = on },
	}
	const ui = { backs: [], lists: [], onChronoBack(x) { this.backs.push(x) }, onChronoList(x) { this.lists.push(x) } }
	const S = Object.create(BoardSession.prototype)
	Object.assign(S, {
		scene, ui, destroyed: false, clientMode: edit ? 'edit' : 'view', viewOnly: !edit, selection: [], follower: null, chronoBack: null,
		model: { has: (id) => items.has(id), abs: (id) => ({ ...items.get(id) }) },
		emitted: 0,
	})
	S.emitSelection = () => { S.emitted++ }
	S.viewInsets = () => ({ top: 0, left: 0, right: 0, bottom: 0 })
	S.chronoList = new ChronoListControl({ show: (s) => ui.onChronoList(s) })
	return { S, scene, ui, items }
}

describe('job 552 AK6: the jump and back', () => {
	test('a pick: 100 % on the event, selected, the button; back: the camera of before, the selection stays', () => {
		const { S, scene, ui } = sessionOf()
		const before = scene.getCamera()
		S.chronoList.tap({ key: 'k', chrono: 'ch', entries: [] })
		assert.equal(S.chronoPick('e1'), true)
		assert.equal(S.chronoList.spot, null, 'the list closed')
		assert.equal(scene.cam.scale, 1)
		assert.equal(1070 - scene.cam.x, 600)
		assert.equal(232 - scene.cam.y, 400)
		assert.deepEqual(scene.sel, ['e1'])
		assert.deepEqual(S.selection, ['e1'])
		assert.equal(scene.back, true)
		assert.deepEqual(ui.backs, [true])
		// a second jump keeps the first camera
		S.chronoPick('e1')
		assert.equal(S.chronoBackNow(), true)
		assert.deepEqual(scene.cam, before)
		assert.deepEqual(scene.sel, ['e1'], 'the selection stays')
		assert.equal(scene.back, false)
		assert.equal(ui.backs.at(-1), false)
		assert.equal(S.chronoBackNow(), false, 'nothing to go back to')
	})

	test('the event deleted: the button goes; a viewer jumps without a selection', () => {
		const { S, scene, ui, items } = sessionOf()
		S.chronoPick('e1')
		items.delete('e1')
		S.checkChronoList()
		assert.equal(S.chronoBack, null)
		assert.equal(scene.back, false)
		assert.equal(ui.backs.at(-1), false)
		const v = sessionOf({ edit: false })
		assert.equal(v.S.chronoPick('e1'), true)
		assert.equal(v.scene.cam.scale, 1)
		assert.deepEqual(v.scene.sel, [])
		assert.equal(v.S.emitted, 0)
	})

	test('the list closes when its chronology is gone', () => {
		const { S, items } = sessionOf()
		S.chronoList.tap({ key: 'k', chrono: 'ch', entries: [] })
		items.delete('ch')
		S.checkChronoList()
		assert.equal(S.chronoList.spot, null)
	})
})
