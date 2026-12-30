/**
 * SPDX-FileCopyrightText: 2026 hotochan123
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
/*
 * Factory job 640 (replaces the contract of job 632): the text editor of an
 * event with a picture (a picture card, a key event with a picture) covers
 * the whole card, picture included, on the card's ground and grows with its
 * text; an event without a picture keeps its editor below the date line.
 */
import { describe, test } from 'node:test'
import assert from 'node:assert/strict'
import { cardPictureH, eventSize } from '../../../src/model/chronoFrame.js'
import { CH_DATE_H } from '../../../src/model/chrono.js'
import { NO_CAT, chronoViews, eventCardFill, eventCardOf } from '../../../src/model/chronoView.js'
import { COVER_FONT, shapeTextBox } from '../../../src/scene/nodes/shape.js'
import { CARD_RADIUS, applyChronoLevel } from '../../../src/scene/nodes/chronoParts.js'
import { ZOOM_LEVEL_BASE } from '../../../src/model/timeFormat.js'
import { GROW_WIDE, TextEditor, growShift, growShiftX } from '../../../src/scene/TextEditor.js'
import { dispatch, installDom } from './fakeDom.mjs'
import { TODAY, germanHistory } from '../../../dev/e2e/fixtures/boards6b.mjs'

function modelOf(items) {
	const map = new Map(items.map((i) => [i.id, i]))
	return { items, has: (id) => map.has(id), get: (id) => map.get(id), childrenOf: (id) => items.filter((i) => i.parent === id).map((i) => i.id), abs: (id) => ({ ...map.get(id), r: 0 }) }
}

/**
 * @param {Function} [change] changes the items before the views are built
 * @return {object} the board "Deutsche Geschichte seit 1945" with its model and views
 */
function board(change = () => {}) {
	const b = structuredClone(germanHistory())
	change(b.items)
	const m = modelOf(b.items)
	return { ...b, m, views: chronoViews(m, b.id, { today: TODAY, lang: 'de' }) }
}

const byText = (items, text) => items.find((i) => i.data?.text === text)

/** The editor's box of an event and the card it lies on. */
function editorOf(b, ev) {
	const v = b.views.items.get(ev.id)
	const card = eventCardOf(b.m, ev.id, TODAY)
	assert.deepEqual(card, v.card, 'the editor lies on the card as drawn')
	return { v, ev, card, box: shapeTextBox(ev, b.m.abs(ev.id), ev.data.text, card) }
}

/** The box is the whole card, picture included, marked to be covered. */
function assertCovers({ v, ev, card, box }, what) {
	assert.ok(v.ph > 0, what + ': a picture is drawn')
	assert.deepEqual([box.x, box.y, box.w, box.h], [card.x, card.y, card.w, card.h], what + ': the whole card')
	assert.equal(box.cover, true, what + ': covered')
	assert.equal(box.fontSize, COVER_FONT, what + ': the size of a card title, not shrunk to the card')
	assert.equal(box.radius, CARD_RADIUS, what + ': the corners of the card')
	const long = shapeTextBox(ev, null, 'Mauerfall' + '\nNoch eine Zeile'.repeat(20), card)
	assert.equal(long.fontSize, COVER_FONT, what + ': a long text keeps the size (the editor grows instead)')
}

/** As before the job: below the date line, not covered. */
function assertPlain({ card, box }, what) {
	assert.deepEqual([box.y, box.h], [card.y + CH_DATE_H, Math.max(0, card.h - CH_DATE_H)], what)
	assert.equal(box.cover, undefined, what + ': not covered')
}

/** A key event with the picture of "Mauerfall" (a second line: its rest). */
const keyWithPicture = (items) => {
	const ev = byText(items, 'Mauerfall')
	ev.data = { ...ev.data, evKind: 'big', text: 'Mauerfall\nDie Grenze ist offen' }
}

describe('job 640: the editor of an event with a picture covers its card', () => {
	test('AK1: a picture card', () => {
		const b = board()
		const ev = byText(b.items, 'Mauerfall')
		assert.equal(ev.data.evKind, 'image')
		assertCovers(editorOf(b, ev), 'picture card')
	})

	test('AK2: a key event with a picture', () => {
		const b = board(keyWithPicture)
		const ev = byText(b.items, 'Mauerfall\nDie Grenze ist offen')
		assert.ok(eventSize(ev.data).ph > 0)
		assertCovers(editorOf(b, ev), 'key event')
	})

	test('AK2: also on a narrower and a cut card', () => {
		for (const change of [
			(ev) => { ev.w = 120 },
			(ev) => { ev.h = eventSize(ev.data).ph - 10 },
		]) {
			const b = board((items) => change(byText(items, 'Mauerfall')))
			const ev = byText(b.items, 'Mauerfall')
			const e = editorOf(b, ev)
			assert.equal(cardPictureH(eventSize(ev.data), e.card), e.v.ph)
			assertCovers(e, 'w ' + ev.w + ' h ' + ev.h)
			assert.ok(e.box.h >= 0, 'never negative')
		}
	})

	test('AK3: every event without a picture keeps its box, a key event without one too, an invalid picture too', () => {
		const b = board()
		for (const e of b.items.filter((i) => i.data?.kind === 'chEvent' && eventSize(i.data).ph === 0)) {
			assertPlain(editorOf(b, e), e.data.text)
		}
		const plain = board((items) => {
			const e = byText(items, 'Mauerfall')
			const rest = { ...e.data }
			for (const k of ['img', 'imgR', 'src']) delete rest[k]
			e.data = { ...rest, evKind: 'big' }
		})
		assertPlain(editorOf(plain, byText(plain.items, 'Mauerfall')), 'key event without a picture')
		const bad = board((items) => {
			const ev = byText(items, 'Mauerfall')
			ev.data = { ...ev.data, img: ['not a picture'] }
		})
		const ev = byText(bad.items, 'Mauerfall')
		assert.equal(eventSize(ev.data).kind, 'card')
		assertPlain(editorOf(bad, ev), 'invalid picture')
	})

	test('AK4: the ground of the card as drawn', () => {
		const b = board()
		const pic = byText(b.items, 'Mauerfall')
		assert.equal(eventCardFill(b.m, pic.id), '#ffffff', 'a picture card is white')
		const k = board(keyWithPicture)
		const key = byText(k.items, 'Mauerfall\nDie Grenze ist offen')
		const light = k.views.items.get(key.id).light
		assert.match(light, /^#[0-9a-f]{6}$/i)
		assert.equal(eventCardFill(k.m, key.id), light, 'a key event: its category tone')
		const nc = board((items) => {
			keyWithPicture(items)
			delete byText(items, 'Mauerfall\nDie Grenze ist offen').data.cat
		})
		assert.equal(eventCardFill(nc.m, byText(nc.items, 'Mauerfall\nDie Grenze ist offen').id), NO_CAT.light, 'no category')
		for (const e of b.items.filter((i) => i.data?.kind === 'chEvent' && eventSize(i.data).ph === 0)) {
			assert.equal(eventCardFill(b.m, e.id), null, e.data.text)
		}
		assert.equal(eventCardFill(b.m, b.id), null, 'the chronology itself')
		assert.equal(eventCardFill(b.m, 'nope'), null)
	})
})

describe('job 640 AK5: a growing editor', () => {
	const make = () => {
		const dom = installDom()
		const root = dom.doc.createElement('div')
		dom.doc.body.appendChild(root)
		const ed = new TextEditor(root, { onIntent: () => {}, onClose: () => {}, setTimer: () => 0, clearTimer: () => {} })
		ed.open({ id: 'E', path: 'data.text', kind: 'shape', value: 'Mauerfall', before: 'Mauerfall', maxLength: 5000 })
		const ta = ed.element
		let content = 0
		Object.defineProperty(ta, 'scrollHeight', { configurable: true, get: () => Math.max(content, parseFloat(ta.style.getPropertyValue('height')) || 0) })
		return { ed, ta, root, setContent: (h) => { content = h } }
	}
	const box = { x: 10, y: 20, w: 168, h: 150, r: 0, padding: 4, fontSize: 14, background: '#ffffff' }
	const height = (ta) => ta.style.getPropertyValue('height')

	test('as high as its text, never below its least height, never a scroll bar', () => {
		const { ed, ta, setContent } = make()
		setContent(400)
		ed.layout({ ...box, grow: true, radius: 8 })
		assert.equal(height(ta), '400px', 'taller text: the editor grows')
		assert.equal(ta.style.getPropertyValue('overflow'), 'hidden', 'no scroll bar')
		assert.equal(ta.style.getPropertyValue('background'), '#ffffff', 'opaque ground')
		assert.equal(ta.style.getPropertyValue('border-radius'), '8px', 'the corners of the card')
		setContent(500)
		dispatch(ta, 'input')
		assert.equal(height(ta), '500px', 'grows on typing')
		setContent(40)
		ed.layout({ ...box, grow: true, fontSize: 12 })
		assert.equal(height(ta), '150px', 'shorter text: back to the card')
	})

	test('round 2: never below the bottom of the overlay; a taller text scrolls inside, the overlay never scrolls', () => {
		const { ed, ta, setContent, root } = make()
		Object.defineProperty(root, 'clientHeight', { get: () => 300 })
		setContent(260)
		ed.layout({ ...box, y: 100, grow: true })
		assert.equal(height(ta), '192px', 'up to 300 − 100 − 8')
		assert.equal(ta.style.getPropertyValue('overflow'), 'hidden auto', 'the rest scrolls inside')
		setContent(180)
		root.scrollTop = 40
		dispatch(ta, 'input')
		assert.equal(height(ta), '180px', 'fits again: no scroll bar')
		assert.equal(ta.style.getPropertyValue('overflow'), 'hidden')
		assert.equal(root.scrollTop, 0, 'the overlay stays where it is')
		ed.layout({ ...box, y: 250, grow: true, fontSize: 12 })
		assert.equal(height(ta), '150px', 'a card low on the board: the card, never smaller, the rest scrolls inside')
		assert.equal(ta.style.getPropertyValue('overflow'), 'hidden auto')
	})

	test('round 3: down to the given limit (the bars at the bottom), its own edge and shadow, the height of its text', () => {
		const { ed, ta, setContent, root } = make()
		Object.defineProperty(root, 'clientHeight', { get: () => 900 })
		setContent(500)
		ed.layout({ ...box, y: 100, grow: true, growLimit: 400 })
		assert.equal(height(ta), '300px', 'down to the limit, not to the overlay bottom')
		assert.equal(ta.style.getPropertyValue('overflow'), 'hidden auto')
		assert.equal(ed.contentHeight, 500, 'the whole text, for the scene to move the board')
		assert.match(ta.style.getPropertyValue('box-shadow'), /0 0 0 1px rgba\(0, 0, 0, 0\.45\)/, 'an edge of its own')
	})

	test('round 6: at its full width from opening, centred on the card, inside the span; never narrower than the card', () => {
		const { ed, ta, root, setContent } = make()
		Object.defineProperty(root, 'clientHeight', { get: () => 900 })
		setContent(40)
		ed.layout({ ...box, x: 300, y: 100, grow: true, growLimit: 400, growSpan: [8, 1000] })
		assert.equal(ta.style.getPropertyValue('width'), `${GROW_WIDE}px`, 'full width before any key, even for a short text')
		assert.equal(height(ta), '150px', 'the card\'s height')
		assert.equal(ta.style.getPropertyValue('overflow'), 'hidden', 'no scroll bar')
		assert.equal(ta.style.getPropertyValue('transform'), `translate(${384 - GROW_WIDE / 2}px, 100px)`, 'centred on the card')
		assert.deepEqual(ed.grownBox, { x: 384 - GROW_WIDE / 2, y: 100, w: GROW_WIDE, h: 150 })
		ed.layout({ ...box, x: 0, y: 100, grow: true, growLimit: 400, growSpan: [8, 1000] })
		assert.equal(ed.grownBox.x, 8, 'never beyond the span')
		ed.layout({ ...box, x: 10, y: 100, grow: true, growLimit: 400, growSpan: [8, 300] })
		assert.deepEqual([ed.grownBox.x, ed.grownBox.w], [8, 292], 'a narrow span: as wide as it allows')
		ed.layout({ ...box, x: 10, w: 600, y: 100, grow: true, growLimit: 400, growSpan: [8, 1000] })
		assert.equal(ta.style.getPropertyValue('width'), '600px', 'a card wider than that keeps its width')
		ed.layout({ ...box, x: 300, y: 100, grow: true, growLimit: 400 })
		assert.equal(ta.style.getPropertyValue('width'), '168px', 'without a span: the card\'s width')
	})

	test('round 6: typing and deleting change only its height, never its width or place (L6)', () => {
		const { ed, ta, root } = make()
		Object.defineProperty(root, 'clientHeight', { get: () => 900 })
		// a paragraph: as many lines fewer as the editor is wider
		let chars = 0
		Object.defineProperty(ta, 'scrollHeight', { get: () => Math.max(Math.round(chars * 168 / parseFloat(ta.style.getPropertyValue('width'))), parseFloat(ta.style.getPropertyValue('height')) || 0) })
		ed.layout({ ...box, x: 300, y: 100, grow: true, growLimit: 400, growSpan: [8, 1000] })
		const seen = new Set()
		const heights = []
		for (const n of [100, 400, 800, 1200, 1600, 2000, 1200, 300, 50]) {
			chars = n
			dispatch(ta, 'input')
			seen.add(`${ta.style.getPropertyValue('width')} ${ta.style.getPropertyValue('transform')}`)
			heights.push(parseFloat(height(ta)))
		}
		assert.deepEqual([...seen], [`${GROW_WIDE}px translate(${384 - GROW_WIDE / 2}px, 100px)`], 'one width and place throughout')
		assert.ok(heights[3] > heights[1] && heights[1] >= 150, `it grows downwards: ${heights}`)
		assert.equal(heights[5], 300, 'down to the bars, then it scrolls inside')
		assert.equal(heights.at(-1), 150, 'back to the card when the text is short again')
	})

	test('round 5: scrolling inside shows that more text follows, until its end', () => {
		const { ed, ta, root, setContent } = make()
		Object.defineProperty(root, 'clientHeight', { get: () => 900 })
		setContent(600)
		ed.layout({ ...box, y: 100, grow: true, growLimit: 400, growSpan: [8, 1000] })
		assert.equal(height(ta), '300px')
		assert.equal(ta.style.getPropertyValue('overflow'), 'hidden auto')
		assert.equal(ed.moreShown, true, 'the hint below')
		const more = root.children.find((c) => c.getAttribute('data-knorke-editor-more') !== null)
		assert.ok(more, 'its element')
		assert.equal(more.style.getPropertyValue('pointer-events'), 'none', 'taps go through it')
		assert.equal(more.style.getPropertyValue('transform'), 'translate(8px, 372px)', 'along the bottom edge')
		assert.equal(more.style.getPropertyValue('width'), `${GROW_WIDE}px`, 'as wide as the editor')
		ta.scrollTop = 292
		dispatch(ta, 'scroll')
		assert.equal(ed.moreShown, false, 'the caret\'s line at the bottom, less than half a line below: no hint over it')
		ta.scrollTop = 270
		dispatch(ta, 'scroll')
		assert.equal(ed.moreShown, true, 'more than a line below')
		ta.scrollTop = 300
		dispatch(ta, 'scroll')
		assert.equal(ed.moreShown, false, 'scrolled to the end: gone')

		ta.scrollTop = 0
		dispatch(ta, 'scroll')
		assert.equal(ed.moreShown, true)
		setContent(200)
		dispatch(ta, 'input')
		assert.equal(ed.moreShown, false, 'the text fits again')
	})

	test('round 5: a card low on the board: the scene gets the height of its text at full width', () => {
		const { ed, ta, root } = make()
		Object.defineProperty(root, 'clientHeight', { get: () => 900 })
		Object.defineProperty(ta, 'scrollHeight', { get: () => Math.max(Math.round(960 * 168 / parseFloat(ta.style.getPropertyValue('width'))), parseFloat(ta.style.getPropertyValue('height')) || 0) })
		ed.layout({ ...box, y: 500, grow: true, growLimit: 800, growSpan: [8, 1000] })
		assert.equal(ta.style.getPropertyValue('width'), `${GROW_WIDE}px`)
		assert.equal(ed.contentHeight, 336, 'the height the scene moves the board for')
	})

	test('round 7: a card under the bars at the top: on opening the board moves down until the editor is below them', () => {
		// the bars at the top reach to 101 px (Board/Outline/Share), the gap is 8: its top may stay at 109 at the highest
		const bars = { limit: 760, least: 165, floor: 109 }
		const { ed } = make()
		ed.layout({ ...box, y: 60, grow: true, growLimit: bars.limit, growSpan: [8, 1358] })
		const g = ed.grownBox
		assert.equal(g.w, GROW_WIDE, 'full width (N4)')
		const dy = growShift({ top: g.y, need: ed.contentHeight, prev: null, ...bars })
		assert.equal(dy, 60 - 109, 'the board moves down by what the bars cover, plus the gap')
		// laid out again where the board moved: all four corners lie below the bars
		ed.layout({ ...box, y: 60 - dy, grow: true, growLimit: bars.limit, growSpan: [8, 1358] })
		const h = ed.grownBox
		for (const [x, y] of [[h.x, h.y], [h.x + h.w, h.y], [h.x, h.y + h.h], [h.x + h.w, h.y + h.h]]) {
			assert.ok(y >= bars.floor && y <= bars.limit, `corner ${x},${y} free of the bars`)
		}
		assert.equal(h.w, GROW_WIDE, 'the width stays')
		assert.equal(growShift({ top: h.y, need: ed.contentHeight, prev: ed.contentHeight, ...bars }), 0, 'typing then moves nothing')
	})

	test('round 7: the board moves down only on opening, never while typing; a card below the bars stays', () => {
		const bars = { limit: 760, least: 165, floor: 109 }
		assert.equal(growShift({ top: 60, need: 150, prev: 150, ...bars }), 0, 'open already: the pan of the user stays')
		assert.equal(growShift({ top: 60, need: 300, prev: 150, ...bars }), 0, 'growing under the bars: never up beyond them')
		assert.equal(growShift({ top: 109, need: 150, prev: null, ...bars }), 0, 'just below the bars')
		assert.equal(growShift({ top: 300, need: 150, prev: null, ...bars }), 0, 'in the middle')
		assert.equal(growShift({ top: 700, need: 150, prev: null, ...bars }), 90, 'low: up by what reaches below (as before)')
		assert.equal(growShift({ top: 200, need: 900, prev: null, ...bars }), 35, 'tall text: up at most to least')
		assert.equal(growShift({ top: 60, need: 150, prev: null, limit: 760, least: 165 }), 0, 'without bars at the top: no floor')
	})

	test('without grow: the given height, scrolling as before', () => {

		const { ed, ta, setContent } = make()
		setContent(400)
		ed.layout(box)
		assert.equal(height(ta), '150px')
		assert.equal(ta.style.getPropertyValue('overflow'), 'hidden auto')
	})

	test('job 655 AK1: a card at the left or right edge moves inside the span on opening, a card inside stays', () => {
		const span = [72, 1358]
		assert.equal(growShiftX({ left: 12, right: 180, span }), -60, 'left: 60 px beyond, the board moves right')
		assert.equal(growShiftX({ left: 1196, right: 1364, span }), 6, 'right: 6 px beyond, the board moves left')
		assert.equal(growShiftX({ left: 400, right: 568, span }), 0, 'inside: nothing moves')
		assert.equal(growShiftX({ left: 72, right: 240, span }), 0, 'level with the span')
		assert.equal(growShiftX({ left: 71.7, right: 239.7, span }), 0, 'below half a px: nothing moves')
		// a card wider than the span (phone, zoom 2): its middle on the span's middle
		assert.equal(growShiftX({ left: -100, right: 400, span: [8, 382] }), 150 - 195)
		assert.equal(growShiftX({ left: 8 - 63, right: 382 + 63, span: [8, 382] }), 0, 'centred already')
	})

	test('job 655 AK2: laid out where the board moved, the editor covers the whole card, at its full width', () => {
		const span = [72, 1358]
		for (const x of [12, 1196, -150, 1300]) {
			const { ed } = make()
			const dx = growShiftX({ left: x, right: x + box.w, span })
			ed.layout({ ...box, x: x - dx, grow: true, growLimit: 800, growSpan: span })
			const g = ed.grownBox
			assert.ok(g.x <= x - dx && g.x + g.w >= x - dx + box.w, `card at ${x}: covered (${g.x}..${g.x + g.w})`)
			assert.ok(g.x >= span[0] && g.x + g.w <= span[1], `card at ${x}: the editor inside the span`)
			assert.equal(g.w, GROW_WIDE, 'the width stays (N4)')
		}
	})
})

describe('job 655 (round 1): zoomed out, the label of an event with a picture goes while its editor is open', () => {
	const part = () => { const n = { shown: true, visible(v) { this.shown = v } }; return n }
	const entry = (ph, textHidden, scale = 0.5) => ({
		lod: ZOOM_LEVEL_BASE + scale * 1000, textHidden, view: { kind: 'chEvent', ph },
		parts: { chrono: { zoom: part(), dot: part(), cardParts: [part()], texts: [], state: {} } },
	})
	test('a picture card at 50 %: label shown, hidden with the editor open, back after it', () => {
		const e = entry(120, false)
		applyChronoLevel(e)
		assert.equal(e.parts.chrono.zoom.shown, true, 'label step: its label with the preview')
		e.textHidden = true
		applyChronoLevel(e)
		assert.equal(e.parts.chrono.zoom.shown, false, 'editor open: no preview beside it')
		e.textHidden = false
		applyChronoLevel(e)
		assert.equal(e.parts.chrono.zoom.shown, true, 'editor closed: back')
	})
	test('an event without a picture keeps its label with the editor open; at 100 % no label at all', () => {
		const e = entry(0, true)
		applyChronoLevel(e)
		assert.equal(e.parts.chrono.zoom.shown, true)
		const c = entry(120, false, 1)
		applyChronoLevel(c)
		assert.equal(c.parts.chrono.zoom.shown, false)
	})
})
