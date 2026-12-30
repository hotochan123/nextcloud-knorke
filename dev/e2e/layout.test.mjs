/**
 * SPDX-FileCopyrightText: 2026 hotochan123
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
/*
 * (Job 637) The layout check of the reference boards (lib/layout.mjs), no browser, no stack: what counts as a
 * collision, what is allowed, and that the three bugs of a real chronology that slipped through before job 637
 * (factory/CONTEXT.md, Known traps) would each be reported.
 * Run: node --test 'dev/e2e/*.test.mjs'
 */
import test from 'node:test'
import assert from 'node:assert/strict'
import { collisions, linesOverTexts, markSources, overlaps, TOL } from './lib/layout.mjs'

const text = (owner, x, y, w, h, t = 'Text') => ({ owner, kind: 'text', x, y, w, h, text: t })
const pic = (owner, x, y, w, h) => ({ owner, kind: 'picture', x, y, w, h })

test('text over text and text over a picture collide, of any owner', () => {
	assert.equal(collisions([text('A', 0, 0, 100, 20), text('B', 50, 10, 100, 20)]).length, 1)
	assert.equal(collisions([text('A', 0, 0, 100, 20), text('A', 0, 10, 100, 20)]).length, 1, 'two lines of one item over each other')
	assert.equal(collisions([text('A', 0, 0, 100, 20), pic('B', 20, 5, 50, 50)]).length, 1)
	assert.equal(collisions([pic('A', 0, 0, 100, 100), pic('B', 50, 50, 100, 100)]).length, 0, 'two pictures: not a text matter')
})

test('touching within the tolerance, empty and invalid boxes do not count', () => {
	assert.equal(TOL, 1)
	assert.equal(collisions([text('A', 0, 0, 100, 20), text('B', 99, 0, 100, 20)]).length, 0, '1 px of anti-aliasing')
	assert.equal(collisions([text('A', 0, 0, 100, 20), text('B', 98, 0, 100, 20)]).length, 1)
	assert.equal(collisions([text('A', 0, 0, 100, 20), text('B', 0, 0, 0, 20), text('C', 0, 0, NaN, 20)]).length, 0)
	assert.equal(overlaps({ x: 0, y: 0, w: 10, h: 10 }, { x: 10, y: 0, w: 10, h: 10 }), false)
})

test('allowed: only the source line of a photo on its own photo, marked from data.src', () => {
	const items = new Map([['E', { id: 'E', data: { src: 'NASA, Apollo 11, gemeinfrei' } }], ['F', { id: 'F', data: {} }]])
	const boxes = markSources([pic('E', 0, 0, 168, 170), text('E', 4, 150, 150, 12, 'NASA, Apollo 11, gem…'), text('E', 4, 60, 100, 14, 'Mondlandung')], items)
	const hits = collisions(boxes)
	assert.equal(hits.length, 1, 'the title over the photo still counts')
	assert.match(hits[0].a + hits[0].b, /Mondlandung/)
	assert.equal(collisions(markSources([pic('F', 0, 0, 100, 100), text('F', 4, 50, 60, 12, 'Quelle')], items)).length, 1, 'no source, no exception')
})

test('the three bugs found on a real chronology before job 637 are each reported', () => {
	// the editor of a picture card over its picture (the editor as a text box of its own)
	assert.equal(collisions([pic('E', 100, 0, 168, 170), { ...text(null, 100, 20, 168, 40, 'Editor'), owner: 'editor' }]).length, 1)
	// a dropped picture event squeezed to a plain card: its picture over its title
	assert.equal(collisions([pic('E', 0, 0, 168, 120), text('E', 8, 100, 150, 16, 'Mondlandung')]).length, 1)
	// a long period name over the next year in "Vertical"
	assert.equal(collisions([text('P', 0, 0, 90, 54, 'Dänisch-Niedersächsischer Krieg'), text(null, 0, 40, 40, 16, '1626')]).length, 1)
})

test('(job 782) a line over a text is reported, unless a clip leaves the text out', () => {
	const T = text('M', 40, -10, 60, 20, 'Freigabe')
	const line = (d, clip = []) => ({ owner: 'D', d, clip })
	const straight = [['M', 0, 0], ['L', 200, 0]]
	const hits = linesOverTexts([line(straight)], [T])
	assert.equal(hits.length, 1)
	assert.equal(hits[0].line, 'D')
	assert.match(hits[0].text, /Freigabe/)
	assert.equal(linesOverTexts([line(straight)], [pic('M', 40, -10, 60, 20)]).length, 0, 'texts only')
	assert.equal(linesOverTexts([line([['M', 0, -9.5], ['L', 200, -9.5]])], [T]).length, 0, 'touching within the tolerance')
	// a curve and a closed path count as drawn
	const curve = [['M', 0, 60], ['C', 50, -60, 90, -60, 140, 60]] // its top at (70, -30)
	assert.equal(linesOverTexts([line(curve)], [text('M', 60, -60, 20, 26)]).length, 0, 'above the curve')
	assert.equal(linesOverTexts([line(curve)], [text('M', 60, -36, 20, 20)]).length, 1)
	assert.equal(linesOverTexts([line([['M', 70, -50], ['L', 120, 50], ['L', 20, 50], ['Z']])], [text('M', 30, 0, 25, 20)]).length, 1, 'the closing side')
	const rect = (x, y, w, h) => [['M', x, y], ['L', x + w, y], ['L', x + w, y + h], ['L', x, y + h], ['Z']]
	const out = (x, w) => ({ rule: 'evenodd', d: [...rect(-10, -50, 300, 100), ...rect(x, -10, w, 20)] })
	assert.equal(linesOverTexts([line(straight, [out(38, 64)])], [T]).length, 0, 'the clip leaves the text out')
	assert.equal(linesOverTexts([line(straight, [out(38, 30)])], [T]).length, 1, 'a clip that leaves out half of it')
	assert.equal(linesOverTexts([line(straight, [out(38, 64), out(60, 80)])], [T]).length, 0, 'two clips over each other')
	assert.throws(() => linesOverTexts([line([['M', 0, 0], ['Q', 1, 1, 2, 2]])], [T]), /unknown/)
})
