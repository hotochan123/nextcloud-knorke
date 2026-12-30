/**
 * SPDX-FileCopyrightText: 2026 hotochan123
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
/*
 * Factory job 774: the shell of the board list (App.vue, createListSync of
 * components/boardList.js) with slow, lost and failed answers of the server.
 */
import { beforeEach, test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { setupOf, useSfc } from './sfc.mjs'

useSfc()
globalThis.window ??= { _oc_webroot: '' }
globalThis.window.location = { pathname: '/index.php/apps/knorke/', href: 'http://nc/index.php/apps/knorke/', search: '', hash: '' }

const { createListSync } = await import('../../../src/components/boardList.js')
const boardsApi = await import('../../../src/api/boards.js')
const { HttpError } = await import('../../../src/sync/http.js')
const App = (await import('../../../src/App.vue')).default
const BoardList = (await import('../../../src/views/BoardList.vue')).default
const { createSSRApp } = await import('vue')
const { renderToString } = await import('vue/server-renderer')

const tick = () => new Promise((resolve) => setTimeout(resolve, 0))
const A = Object.freeze({ id: 1, title: 'Alt', role: 'owner', source: 'own', updatedAt: 5, favorite: false })
const B = Object.freeze({ id: 2, title: 'Zwei', role: 'owner', source: 'own', updatedAt: 4, favorite: false })

/** @type {Array<{method: string, url: string, body: any, resolve: Function, reject: Function}>} the open requests, oldest first */
let open

beforeEach(() => {
	open = []
	globalThis._nc_auth_requestToken = 'tok1'
	boardsApi.deps.urlOf = (p) => p
	boardsApi.deps.request = (method, url, opts) => new Promise((resolve, reject) => open.push({ method, url, body: opts.body, resolve, reject }))
})

/**
 * @param {string} method HTTP method
 * @return {Promise<object>} the oldest open request, which has this method
 */
async function next(method) {
	await tick()
	const r = open.shift()
	assert.equal(r?.method, method)
	return r
}

/** @param {object[]} [list] boards loaded @return {Promise<object>} App's bindings on the list page */
async function shell(list = [A, B]) {
	const { bindings } = setupOf(App, {})
	const done = bindings.loadBoards()
	;(await next('GET')).resolve({ boards: list })
	await done
	return bindings
}

const lost = () => new HttpError(0, 'network')

test('F1: a list answer older than a rename, a star or a deletion is dropped and the list asked for again', async () => {
	const b = await shell()
	const loading = b.loadBoards()
	const slow = await next('GET')
	b.openRename(b.boards.value[0])
	b.draft.value = 'Neu'
	const renaming = b.rename()
	;(await next('PATCH')).resolve({ board: { id: 1, title: 'Neu' } })
	await renaming
	slow.resolve({ boards: [A, B] })
	const again = await next('GET')
	assert.equal(b.boards.value[0].title, 'Neu', 'the old answer changes nothing')
	again.resolve({ boards: [{ ...A, title: 'Neu' }, B] })
	await loading
	assert.equal(b.boards.value[0].title, 'Neu')

	const second = b.loadBoards()
	const slow2 = await next('GET')
	b.openDelete(b.boards.value[1])
	const removing = b.remove()
	;(await next('DELETE')).resolve({ deleted: true })
	await removing
	slow2.resolve({ boards: [A, B] })
	;(await next('GET')).resolve({ boards: [A] })
	await second
	assert.deepEqual(b.boards.value.map((x) => x.id), [1])
})

test('F1: a load waits for the change still on its way; a newer load takes over from an older one', async () => {
	const sync = createListSync()
	let saved
	const change = sync.track(() => new Promise((resolve) => { saved = resolve }))
	let asked = 0
	const load = sync.load(async () => [++asked])
	await tick()
	assert.equal(asked, 0, 'the answer could still be without the change')
	saved(true)
	assert.equal(await change, true)
	assert.deepEqual(await load, [1])

	const answers = []
	const older = sync.load(() => new Promise((resolve) => answers.push(resolve)))
	await tick()
	const newer = sync.load(() => new Promise((resolve) => answers.push(resolve)))
	await tick()
	answers[1](['new'])
	answers[0](['old'])
	assert.equal(await older, null)
	assert.deepEqual(await newer, ['new'])
	await assert.rejects(sync.load(async () => { throw lost() }), /network/)
})

/** @param {object} props BoardList props @return {Promise<string>} its HTML */
const renderList = (props) => renderToString(createSSRApp(BoardList, { boards: [], loading: false, error: '', filter: 'all', favoriteBusy: [], ...props }))

test('F2: a failed load keeps the boards loaded before, says so above them and offers "Try again", without a session "Sign in again"', async () => {
	const b = await shell()
	const loading = b.loadBoards()
	;(await next('GET')).reject(lost())
	await loading
	assert.deepEqual(b.boards.value.map((x) => x.id), [1, 2])
	assert.equal(b.signedOut.value, false)
	const html = await renderList({ boards: b.boards.value, error: b.listError.value })
	assert.match(html, /data-knorke-error="list"[\s\S]*data-knorke-action="list-retry"[^>]*>\s*Try again[\s\S]*data-knorke-board="1"/)
	b.retryList()
	;(await next('GET')).resolve({ boards: [A] })
	await tick()
	assert.equal(b.listError.value, '')
	assert.deepEqual(b.boards.value.map((x) => x.id), [1])

	const again = b.loadBoards()
	;(await next('GET')).reject(new HttpError(401, 'http_401'))
	await again
	assert.equal(b.signedOut.value, true)
	assert.match(await renderList({ boards: [A], error: b.listError.value, signedOut: true }), /data-knorke-action="list-retry"[^>]*>\s*Sign in again/)
	let reloaded = 0
	globalThis.window.location.replace = () => { reloaded++ }
	b.retryList()
	await tick()
	assert.equal(reloaded, 1, 'the page reloads and Nextcloud asks for the login')
	assert.equal(open.length, 0)
	// nothing loaded yet: the empty state, never "No boards yet"
	assert.doesNotMatch(await renderList({ error: 'x' }), /data-knorke-empty|data-knorke-error/)
})

test('F3: a board deleted elsewhere: deleting it here is done, renaming it says so; both take its row away', async () => {
	const gone = () => new HttpError(404, 'not_found', 'x', null, true)
	const b = await shell()
	b.openDelete(b.boards.value[0])
	const removing = b.remove()
	;(await next('DELETE')).reject(gone())
	await removing
	assert.deepEqual(b.boards.value.map((x) => x.id), [2])
	assert.equal(b.dialog.value, null)
	b.openRename(b.boards.value[0])
	b.draft.value = 'Neu'
	const renaming = b.rename()
	;(await next('PATCH')).reject(gone())
	await renaming
	assert.deepEqual(b.boards.value, [])
	assert.equal(b.dialog.value, null)
	assert.equal(b.busy.value, false)
	// any other error keeps the row and the dialog
	const c = await shell()
	c.openDelete(c.boards.value[0])
	const failing = c.remove()
	;(await next('DELETE')).reject(lost())
	await failing
	assert.equal(c.boards.value.length, 2)
	assert.equal(c.dialog.value, 'delete')
})

test('F4: the answer to "Create" is lost: the list tells whether the board exists; it opens, a second one is never needed', async () => {
	const pushed = []
	globalThis.window.history = { pushState: (s, x, url) => pushed.push(url) }
	const b = await shell()
	b.openCreate()
	open = [] // the templates of the dialog
	b.draft.value = 'Doppelt'
	const creating = b.create()
	;(await next('POST')).reject(lost())
	;(await next('GET')).resolve({ boards: [{ ...A, id: 9, title: 'Doppelt' }, A, B] })
	await creating
	await tick()
	assert.equal(b.dialog.value, null)
	assert.equal(pushed.length, 1)
	assert.match(pushed[0], /\/b\/9$/)

	// not there: it failed; a board of that name from before is not the new one
	const c = await shell([{ ...A, title: 'Doppelt' }])
	c.openCreate()
	open = []
	c.draft.value = 'Doppelt'
	const failing = c.create()
	;(await next('POST')).reject(lost())
	;(await next('GET')).resolve({ boards: [{ ...A, title: 'Doppelt' }] })
	await failing
	assert.equal(c.dialog.value, 'create', 'the dialog stays for another try')
	assert.equal(pushed.length, 1)

	// an answer of the app itself needs no look
	const again = c.create()
	;(await next('POST')).reject(new HttpError(429, 'too_many', 'x', null, true))
	await again
	assert.equal(open.length, 0)
})

test('F5: leaving the page (the back key) closes the dialog of the list', async () => {
	const b = await shell()
	for (const openIt of [() => { b.openCreate(); open = [] }, () => b.openRename(A), () => b.openDelete(A)]) {
		openIt()
		assert.notEqual(b.dialog.value, null)
		b.onRoute({ name: 'board', id: 2 })
		assert.equal(b.dialog.value, null)
		assert.equal(b.target.value, null)
		assert.deepEqual(b.route.value, { name: 'board', id: 2 })
		b.onRoute({ name: 'list' })
	}
})

test('F6: picking a filter closes the navigation where it lies over the list, and only there', async () => {
	const { subscribe } = await import('@nextcloud/event-bus')
	const heard = []
	subscribe('toggle-navigation', (x) => heard.push(x))
	const b = await shell()
	try {
		for (const [width, closed] of [[390, 1], [820, 2], [1024, 2], [1366, 2]]) {
			globalThis.document = { documentElement: { clientWidth: width } }
			b.pickFilter(null, 'mine')
			assert.equal(b.filter.value, 'mine')
			assert.equal(heard.length, closed, String(width))
		}
	} finally {
		delete globalThis.document
	}
	assert.deepEqual(heard[0], { open: false })
})

test('F8: "Rename" and "Delete" of a card close their menu, so it never covers the dialog', async () => {
	const html = await renderList({ boards: [A] })
	for (const action of ['rename', 'delete']) {
		assert.match(html, new RegExp(`data-stub="NcActionButton" close-after-click(="[^"]*")? data-knorke-action="${action}"`))
	}
})

test('F8: when the dialog of "Rename" or "Delete" goes, a lost focus returns to the card\'s "…", a held one stays', async () => {
	const app = await shell()
	const focused = []
	const card = { querySelector: (sel) => (sel === '.knorke-list__actions button' ? { focus: () => focused.push('menu') } : null) }
	const body = {}
	globalThis.document = { body, activeElement: body, querySelector: (sel) => (sel === '[data-knorke-board="1"]' ? card : null) }
	try {
		for (const active of [body, {}]) {
			document.activeElement = active
			app.openRename(A)
			await tick()
			app.closeDialog()
			await tick()
			await tick()
		}
		assert.deepEqual(focused, ['menu'])
	} finally {
		delete globalThis.document
	}
})

test('F9: only the owner\'s name of a shared board is cut off; its origin and access stand in a line that wraps', () => {
	const css = readFileSync(new URL('../../../src/styles/knorke.css', import.meta.url), 'utf8')
	assert.match(css, /\n\.knorke-list__origin \{\s*white-space: normal;/)
	assert.ok(css.indexOf('\n.knorke-list__origin {') > css.indexOf('\n.knorke-list__meta {'), 'after the rule it changes')
})
