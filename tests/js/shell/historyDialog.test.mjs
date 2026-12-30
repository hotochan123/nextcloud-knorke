/**
 * SPDX-FileCopyrightText: 2026 hotochan123
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
/*
 * Factory job 774: the history dialog (components/HistoryDialog.vue) with
 * failed, lost and outdated answers of the server.
 */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { setupOf, useSfc } from './sfc.mjs'

useSfc()
globalThis.window ??= { _oc_webroot: '' }

const { HttpError } = await import('../../../src/sync/http.js')
const HistoryDialog = (await import('../../../src/components/HistoryDialog.vue')).default
const { createSSRApp } = await import('vue')
const { renderToString } = await import('vue/server-renderer')

const S = (id, name) => ({ id, name, kind: 'named', at: 1, sketch: [] })
const gone = () => new HttpError(404, 'not_found', 'x', null, true)
const lost = () => new HttpError(0, 'network')

/**
 * @param {object} api the calls the test answers itself
 * @return {object} bindings of the dialog
 */
const dialog = (api) => setupOf(HistoryDialog, { boardId: 7, confirm: null, restoring: false, api }).bindings

test('F3: a state deleted elsewhere is gone after "Delete", without an error', async () => {
	let list = [S('a', 'A'), S('b', 'B')]
	const b = dialog({
		historyStates: async () => list,
		deleteHistoryState: async () => { list = [S('b', 'B')]; throw gone() },
	})
	await b.load()
	await b.remove(b.states.value[0])
	assert.deepEqual(b.states.value.map((s) => s.id), ['b'])
	assert.equal(b.working.value, false)
})

test('F52: a failed load says so with "Try again", never "No saved states yet"; a state loaded before stays', async () => {
	let answer = async () => { throw lost() }
	const b = dialog({ historyStates: () => answer() })
	const html = () => renderToString(createSSRApp({ ...HistoryDialog, setup: () => b }, { boardId: 7 }))
	await b.load()
	assert.match(await html(), /data-knorke-error="history-load"[\s\S]*The history could not be loaded\.[\s\S]*data-knorke-action="history-retry"[^>]*>\s*Try again/)
	assert.doesNotMatch(await html(), /history-empty/)
	answer = async () => [S('a', 'A')]
	await b.load()
	assert.doesNotMatch(await html(), /history-load/)
	assert.match(await html(), /data-knorke-state="a"/)
	answer = async () => { throw lost() }
	await b.load()
	assert.match(await html(), /history-load[\s\S]*data-knorke-state="a"/)
	answer = async () => []
	await b.load()
	assert.match(await html(), /history-empty/)
})

test('F4: the answer to "Save state" is lost: the list loads again; a state that is there counts as saved', async () => {
	let list = [S('a', 'Stand B')]
	let kept = true
	const b = dialog({
		historyStates: async () => list,
		saveHistoryState: async (id, name) => { if (kept) list = [S('n', name), ...list]; throw lost() },
	})
	await b.load()
	b.name.value = 'Stand B'
	await b.save()
	assert.deepEqual(b.states.value.map((s) => s.id), ['n', 'a'])
	assert.equal(b.name.value, '', 'saved: the field is free again')
	kept = false
	b.name.value = 'Stand B'
	await b.save()
	assert.equal(b.name.value, 'Stand B', 'not saved: the name stays for another try')
	assert.equal(b.working.value, false)
})
