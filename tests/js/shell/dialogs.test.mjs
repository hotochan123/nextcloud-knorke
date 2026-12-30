/**
 * SPDX-FileCopyrightText: 2026 hotochan123
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
/*
 * Factory job 774: the shell's small dialogs (ConfirmDialog.vue,
 * PrivateWritingDialog.vue): Esc from every element, the look of their rows.
 */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { setupOf, useSfc } from './sfc.mjs'

useSfc()
globalThis.window ??= { _oc_webroot: '' }

const read = (f) => readFileSync(new URL('../../../' + f, import.meta.url), 'utf8')
const ConfirmDialog = (await import('../../../src/components/ConfirmDialog.vue')).default

test('F7: Esc in a field cancels a question and closes "Private writing"; not while busy or composing a character', () => {
	const press = (props, over = {}) => {
		const { bindings, emitted } = setupOf(ConfirmDialog, { name: 'x', busy: false, ...props })
		const e = { isComposing: false, stopped: false, preventDefault() {}, stopPropagation() { this.stopped = true }, ...over }
		bindings.onEsc(e)
		return { emitted, e }
	}
	const r = press({})
	assert.deepEqual(r.emitted, [['cancel']])
	assert.equal(r.e.stopped, true, 'NcModal does not hear it a second time')
	assert.deepEqual(press({ busy: true }).emitted, [])
	assert.deepEqual(press({}, { isComposing: true }).emitted, [])
	// on the dialog itself, so every element inside counts
	assert.match(read('src/components/ConfirmDialog.vue'), /<NcDialog [^>]*@keydown\.esc="onEsc"/)
	assert.match(read('src/components/PrivateWritingDialog.vue'), /<NcDialog [^>]*@keydown\.esc\.stop\.prevent="\$emit\('close'\)"/)
})

test('F69: ending a vote and leaving a board ask with a short title and the rest as text; a long title breaks before the close button', () => {
	const view = read('src/views/BoardView.vue')
	assert.match(view, /:name="t\('knorke', 'End voting\?'\)"\s+:message="t\('knorke', 'Votes can\\'t be changed afterwards\.'\)"/)
	assert.match(view, /name: t\('knorke', 'Leave board\?'\),\s+message: t\('knorke', 'This device forgets your guest name\./)
	assert.match(view, /:message="ask\.message"/)
	assert.match(read('src/styles/knorke.css'), /\.knorke-dialog \.dialog__name \{\s*padding-inline: [^;]*var\(--default-clickable-area\);/)
})

test('F70: the choices of "Private writing" are rows like those of "Start voting": the radio beside its text', async () => {
	const { createSSRApp } = await import('vue')
	const { renderToString } = await import('vue/server-renderer')
	const PrivateWritingDialog = (await import('../../../src/components/PrivateWritingDialog.vue')).default
	const html = await renderToString(createSSRApp(PrivateWritingDialog, { frames: [{ id: 'f1', title: 'Ideen' }], initial: null, busy: false }))
	const rows = [...html.matchAll(/<label class="knorke-votesetup__option"[^>]*><input[^>]*type="radio"[^>]*><span[^>]*>([^<]*)<\/span><\/label>/g)].map((m) => m[1])
	assert.deepEqual(rows, ['Whole board', 'Ideen'])
})
