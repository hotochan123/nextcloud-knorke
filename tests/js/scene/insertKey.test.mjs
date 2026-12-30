/**
 * SPDX-FileCopyrightText: 2026 hotochan123
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
/*
 * Factory job 532, AK2 (scene part): the key Z with the canvas focus calls
 * onInsert('plan') (the shell opens the gallery "Insert" at the project
 * plan) where the board may be edited; never in a text field, with Shift,
 * Ctrl/⌘ (undo stays) or Alt, on auto-repeat, in a view-only scene.
 */
import { afterEach, test } from 'node:test'
import assert from 'node:assert/strict'
import { note, setupScene } from './sceneHarness.mjs'

const A = '01JA0000000000000000000001'
let h

afterEach(() => {
	h?.destroy?.()
	h = null
})

const asked = () => h.log.filter((e) => e[0] === 'onInsert')

test('job 532 AK2: Z with the canvas focus calls onInsert("plan") once with preventDefault; no intent, the tool and the selection stay', () => {
	h = setupScene([note(A)])
	// (job 648) only without a selection: on a selected note Z writes into it
	h.scene.setTool('sticky')
	h.focusCanvas()
	h.log.length = 0
	const e = h.key('z')
	assert.equal(e.defaultPrevented, true)
	assert.deepEqual(asked(), [['onInsert', 'plan']])
	assert.deepEqual(h.intents(), [])
	assert.equal(h.scene.getTool(), 'sticky')
	assert.deepEqual(h.scene.getSelection(), [])
	h.key('Z', { shiftKey: false })
	assert.equal(asked().length, 2, 'Caps Lock: Z as well')
})

test('job 532 AK2: Ctrl+Z and ⌘Z stay undo; Shift+Z, Alt+Z, auto-repeat, a text field, a view-only scene and modes view or vote: no gallery', () => {
	h = setupScene([note(A)])
	h.focusCanvas()
	h.log.length = 0
	h.key('z', { ctrlKey: true })
	h.key('z', { metaKey: true })
	assert.deepEqual(h.intents().map((i) => i.type), ['undo', 'undo'])
	h.key('Z', { shiftKey: true })
	h.key('z', { altKey: true })
	h.key('z', { repeat: true })
	const input = h.dom.doc.createElement('input')
	h.dom.doc.body.appendChild(input)
	h.key('z', { target: input })
	assert.equal(asked().length, 0)
	h.scene.setViewOnly(true)
	h.focusCanvas()
	h.key('z')
	assert.equal(asked().length, 0, 'view-only')
	h.scene.setViewOnly(false)
	for (const mode of ['view', 'vote']) {
		h.scene.setMode(mode)
		h.focusCanvas()
		h.key('z')
		assert.equal(asked().length, 0, mode)
	}
})
