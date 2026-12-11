/**
 * SPDX-FileCopyrightText: 2026 hotochan123
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
/*
 * Factory job 540 AK7: a toast with a button (util/toast.js, the notice "Plan extended to … · Undo"): the button is a
 * native <button> with its label after the text; a click runs the action once and closes the toast; without a click it
 * goes after its timeout (8 s) and the action never runs; a toast without an action stays plain text.
 */
import { test, afterEach, beforeEach, mock } from 'node:test'
import assert from 'node:assert/strict'
import { dispatch, installDom } from '../scene/fakeDom.mjs'
import { showInfo } from '../../../src/util/toast.js'

let dom = null
beforeEach(() => {
	dom = installDom()
	mock.timers.enable({ apis: ['setTimeout'] })
})
afterEach(() => {
	mock.timers.reset()
	dom?.restore()
	dom = null
})

const toasts = () => (dom.doc.body.querySelector?.('.knorke-toasts')?.children ?? dom.doc.body.children.at?.(-1)?.children ?? [])

test('AK7 the button "Undo": a native button after the text; a click runs the action once and closes the toast', () => {
	let runs = 0
	showInfo('Plan extended to Apr 2', { timeout: 8000, hook: 'plan-grown', action: { label: 'Undo', onClick: () => runs++ } })
	const [el] = [...toasts()]
	assert.equal(el.getAttribute('data-knorke-toast'), 'plan-grown')
	const [text, btn] = el.children
	assert.equal(text.textContent, 'Plan extended to Apr 2')
	assert.equal(btn.tagName.toLowerCase(), 'button')
	assert.equal(btn.type, 'button')
	assert.equal(btn.textContent, 'Undo')
	dispatch(btn, 'click')
	dispatch(btn, 'click')
	assert.equal(runs, 1, 'once')
	assert.ok(el.classList.contains('knorke-toast--out'), 'closing')
	mock.timers.tick(200)
	assert.equal(el.parentNode, null, 'gone')
})

test('AK7 no click: the toast goes after 8 s, the action never runs; without an action plain text', () => {
	let runs = 0
	showInfo('Plan now starts on Dec 28', { timeout: 8000, action: { label: 'Undo', onClick: () => runs++ } })
	const [el] = [...toasts()]
	mock.timers.tick(7999)
	assert.ok(!el.classList.contains('knorke-toast--out'), 'still there before 8 s')
	mock.timers.tick(1)
	assert.ok(el.classList.contains('knorke-toast--out'))
	mock.timers.tick(200)
	assert.equal(runs, 0)
	showInfo('Plain')
	const plain = [...toasts()].at(-1)
	assert.equal(plain.textContent, 'Plain')
	assert.equal(plain.children.length, 0)
})
