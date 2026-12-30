/**
 * SPDX-FileCopyrightText: 2026 hotochan123
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
/*
 * (Job 637) layoutCheck.js layoutRects: the boxes of the texts and pictures of an export's commands, the input of
 * the layout check of the reference boards (dev/e2e/lib/layout.mjs collisions).
 */
import test from 'node:test'
import assert from 'node:assert/strict'
import { VectorContext } from '../../../src/scene/vectorContext.js'
import { layoutRects } from '../../../src/scene/layoutCheck.js'

const PIC = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg=='
const ctx = () => new VectorContext({ measure: (font, text) => ({ width: 10 * text.length, shift: 0 }) })
const near = (a, b) => Math.abs(a - b) < 1e-9

test('a text spans its measured width, 0.8 of its size above the baseline and 0.2 below, in the group\'s item', () => {
	const c = ctx()
	c.beginGroup('A')
	c.font = '20px sans-serif'
	c.translate(100, 50)
	c.fillText('Hallo', 5, 30)
	c.endGroup()
	const [r] = layoutRects(c.ops)
	assert.equal(r.owner, 'A')
	assert.equal(r.kind, 'text')
	assert.equal(r.text, 'Hallo')
	assert.ok(near(r.x, 105) && near(r.w, 50) && near(r.y, 80 - 16) && near(r.h, 20), JSON.stringify(r))
})

test('a scaled picture, a label group belongs to its item, nothing outside a group has an owner', () => {
	const c = ctx()
	c.beginGroup('label-B')
	c.scale(2, 2)
	c.drawImage({ src: PIC }, 10, 10, 40, 30)
	c.endGroup()
	c.font = '10px sans-serif'
	c.fillText('frei', 0, 0)
	const [p, t] = layoutRects(c.ops)
	assert.deepEqual({ ...p }, { owner: 'B', kind: 'picture', x: 20, y: 20, w: 80, h: 60 })
	assert.equal(t.owner, null)
})

test('a clip cuts the box; what the clip hides entirely, blanks and invisible pictures are left out', () => {
	const c = ctx()
	c.beginGroup('C')
	c.font = '10px sans-serif'
	c.save()
	c.beginPath()
	c.rect(0, 0, 30, 100)
	c.clip()
	c.fillText('abcdef', 0, 20)
	c.fillText('zz', 40, 20)
	c.restore()
	c.fillText('   ', 0, 50)
	c.globalAlpha = 0
	c.drawImage({ src: PIC }, 0, 0, 10, 10)
	c.endGroup()
	const r = layoutRects(c.ops)
	assert.equal(r.length, 1, JSON.stringify(r))
	assert.ok(near(r[0].x, 0) && near(r[0].w, 30), JSON.stringify(r[0]))
})
