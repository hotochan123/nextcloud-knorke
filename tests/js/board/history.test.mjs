/**
 * SPDX-FileCopyrightText: 2026 hotochan123
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
/*
 * Factory job 287 (AK7): board/history.js – the title of a restored copy,
 * who sees "History …", and the transport of the read-only view of a state.
 */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { TITLE_MAX, copyTitle, historyTransport, longTime, mayUseHistory, restoreCopy, shortTime } from '../../../src/board/history.js'

const AT = new Date(2026, 10, 2, 14, 5).getTime()

test('job 287: copyTitle "<title> (state DD.MM. HH:MM)" in local time, cut to the title limit', () => {
	assert.equal(shortTime(AT), '02.11. 14:05')
	assert.equal(longTime(AT), '02.11.2026 14:05')
	assert.equal(copyTitle('Retro', AT), 'Retro (state 02.11. 14:05)')
	assert.equal(copyTitle('  Retro  ', AT), 'Retro (state 02.11. 14:05)')
	assert.equal(copyTitle('', AT), 'Board (state 02.11. 14:05)')
	assert.equal(copyTitle(null, AT), 'Board (state 02.11. 14:05)')
	const long = copyTitle('🎯'.repeat(300), AT)
	assert.equal([...long].length, TITLE_MAX)
	assert.ok(long.endsWith(' (state 02.11. 14:05)'))
})

test('job 287: History … only for owner and facilitators of a board opened by an account, never in the view of a state', () => {
	assert.equal(mayUseHistory({ mode: 'user', me: { role: 'owner', mod: true } }), true)
	assert.equal(mayUseHistory({ mode: 'user', me: { role: 'edit', mod: true } }), true, 'Can facilitate')
	for (const me of [{ role: 'edit', mod: false }, { role: 'vote', mod: false }, { role: 'view', mod: false }, null]) {
		assert.equal(mayUseHistory({ mode: 'user', me }), false, JSON.stringify(me))
	}
	assert.equal(mayUseHistory({ mode: 'guest', me: { role: 'edit', mod: true } }), false, 'guests never')
	assert.equal(mayUseHistory({ mode: 'user', me: { role: 'owner', mod: true }, viewing: true }), false)
})

test('job 287: the transport of a state loads it once as the snapshot and answers every sync with nothing new', async () => {
	const calls = []
	const snap = { proto: 2, now: 5000, rev: 41, board: { id: 7, role: 'view' }, me: { role: 'view', mod: false }, items: [{ id: 'a' }], state: { id: '123456789012345', at: AT } }
	let clock = 1000
	const tr = historyTransport(7, '123456789012345', { load: async (id, s) => { calls.push([id, s]); return snap }, now: () => clock })
	assert.equal(tr.kind, 'user')
	assert.equal(tr.comments, undefined, 'no comments in the view')
	assert.equal(tr.tags, undefined)
	assert.equal(tr.state(), null)
	assert.equal(await tr.snapshot(), snap)
	assert.deepEqual(calls, [[7, '123456789012345']])
	assert.deepEqual(tr.state(), snap.state)
	clock = 3000
	assert.deepEqual(await tr.sync({ ops: [] }), { rev: 41, now: 7000 }, 'the same rev, the server clock carried on')
	assert.equal(calls.length, 1, 'sync sends nothing')
})

test('job 287: restoreCopy sends the copy title and toasts "Copy created"; a board limit or an error toasts and gives null', async () => {
	const sent = []
	const toasts = []
	const o = { info: (m, x) => toasts.push(['info', m, x.hook]), error: (m, x) => toasts.push(['error', m, x.hook]) }
	const id = await restoreCopy(7, { id: '123456789012345', at: AT }, 'Retro', { ...o, restore: async (...a) => { sent.push(a); return 12 } })
	assert.equal(id, 12)
	assert.deepEqual(sent, [[7, '123456789012345', 'Retro (state 02.11. 14:05)']])
	assert.deepEqual(toasts, [['info', 'Copy created', 'history-restored']])
	toasts.length = 0
	const limit = Object.assign(new Error('x'), { code: 'rate_limited' })
	assert.equal(await restoreCopy(7, { id: '123456789012345', at: AT }, 'Retro', { ...o, restore: async () => { throw limit } }), null)
	assert.equal(await restoreCopy(7, { id: '123456789012345', at: AT }, 'Retro', { ...o, restore: async () => null }), null)
	assert.deepEqual(toasts, [['error', 'You have reached the maximum number of boards.', 'history-failed'], ['error', 'The copy could not be created.', 'history-failed']])
})
