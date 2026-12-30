/**
 * SPDX-FileCopyrightText: 2026 hotochan123
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
/*
 * Factory job 783: the tap that opens a time view does nothing in it. The
 * browser case is E138@390x844 (4b).
 */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { ownPress } from '../../../src/util/ownPress.js'

/** @return {boolean} whether the event got through to the view */
function passes(press, type, detail = 1) {
	const done = []
	press.click({ type, detail, preventDefault: () => done.push('default'), stopPropagation: () => done.push('stop') })
	assert.ok(done.length === 0 || done.length === 2, 'both or none')
	return done.length === 0
}

test('mousedown and click of the tap that opened the view are stopped, however late and often', () => {
	const press = ownPress()
	for (let i = 0; i < 3; i++) {
		assert.equal(passes(press, 'mousedown'), false)
		assert.equal(passes(press, 'click'), false)
	}
})

test('the first press that begins in the view works at once, and all after it', () => {
	const press = ownPress()
	assert.equal(passes(press, 'click'), false)
	press.down()
	for (let i = 0; i < 2; i++) {
		assert.equal(passes(press, 'mousedown'), true)
		assert.equal(passes(press, 'click'), true)
	}
})

test('a click without a pointer (Enter, a screen reader) passes before any press; each opening starts anew', () => {
	const press = ownPress()
	assert.equal(passes(press, 'click', 0), true)
	assert.equal(passes(press, 'click'), false)
	press.down()
	assert.equal(passes(ownPress(), 'click'), false)
})

test('the time view hangs it on its root in the capture phase', () => {
	const vue = fs.readFileSync(new URL('../../../src/components/TimeView.vue', import.meta.url), 'utf8')
	const root = vue.slice(vue.indexOf('<section ref="root"'), vue.indexOf('<div class="knorke-timeview__page"'))
	assert.match(root, /@pointerdown\.capture="press\.down"/)
	assert.match(root, /@mousedown\.capture="press\.click"/)
	assert.match(root, /@click\.capture="press\.click"/)
	assert.match(vue, /^const press = ownPress\(\)$/m)
})
