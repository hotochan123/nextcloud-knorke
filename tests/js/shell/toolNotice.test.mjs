/**
 * SPDX-FileCopyrightText: 2026 hotochan123
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
/*
 * Factory job 648 (AK6): the notice of a tool switched by its letter,
 * components/toolNotice.js: "Tool: Shape (S)", hook tool, short, it hides
 * the previous one; the key from the one formatter (⌘ platforms alike).
 */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { TOOL_NOTICE_MS, toolKeyNotice } from '../../../src/components/toolNotice.js'

/** @return {{info: Function, shown: Array}} a recording toast */
function toasts() {
	const shown = []
	const info = (text, o) => {
		const x = { text, o, hidden: 0, hideToast: () => { x.hidden++ } }
		shown.push(x)
		return x
	}
	return { info, shown }
}

test('job 648 AK6: "Tool: Shape (S)" with hook tool for a short time; the next one hides it; n counts the switches', () => {
	const { info, shown } = toasts()
	const a = toolKeyNotice('shape', false, null, info)
	assert.equal(shown[0].text, 'Tool: Shape (S)')
	assert.deepEqual(shown[0].o, { hook: 'tool', timeout: TOOL_NOTICE_MS })
	assert.ok(TOOL_NOTICE_MS <= 3000, 'short')
	assert.deepEqual([a.tool, a.n], ['shape', 1])
	const b = toolKeyNotice('laser', true, a, info)
	assert.equal(shown[1].text, 'Tool: Laser pointer (K)')
	assert.equal(shown[0].hidden, 1, 'the previous one goes')
	assert.equal(shown[1].hidden, 0)
	assert.deepEqual([b.tool, b.n], ['laser', 2])
	assert.equal(toolKeyNotice('select', false, b, info).n, 3)
	assert.equal(shown[2].text, 'Tool: Select (V)')
})
