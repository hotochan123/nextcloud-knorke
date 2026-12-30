/**
 * SPDX-FileCopyrightText: 2026 hotochan123
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
/*
 * Board history (factory job 287).
 *
 * E102 alice (owner, Chromium 1440 × 900, keyboard and mouse) on a board of
 * her own: frame F "Wichtig" with note N "Bleibt" in it, a loose note X
 * "Rest" (the board never gets empty, so no start tiles). Steps:
 *   (1) "⋯" → "History …" opens [data-knorke-dialog=history] with the empty
 *       hint;
 *   (2) the name "after workshop" and "Save state": the list shows it;
 *   (3) F and N are deleted (the server): the running board loses them;
 *   (4) "Open" of the state: the banner [data-knorke-banner=history], the
 *       board read-only (mode view) with F and N;
 *   (5) Ctrl+A, Ctrl+C there, "Back to board": the banner is gone, the
 *       running board still without F;
 *   (6) Ctrl+V: a frame "Wichtig" with a note "Bleibt" is back;
 *   (7) "History …" again, "Restore as copy": a new board opens, titled
 *       "E102 Verlauf (state DD.MM. HH:MM)", with the frame and the note.
 * Own board, no instance setting: after E101, before E09.
 * Flake gate: --only E102 --repeat 3.
 *
 * Check labels start with exactly ONE owner (SPEC-M1 §9.6): [S] scene, [U]
 * the shell, [D] a harness precondition, [B] a server answer. Waiting polls
 * from Node with until() (CSP, trap 9.10).
 */
import { K, api, put, ulid, seedOps, openBoard, itemMap, until } from '../lib/harness.mjs'
import { BOARD_MENUS, menuAction } from '../lib/moderation.mjs'

const DIALOG = '[data-knorke-dialog=history]'
const TITLE = 'E102 Verlauf'

/** @return {Promise<Array<object>>} the items of the shown board */
const itemsOf = async (page) => [...(await itemMap(page)).values()]
const frameWichtig = (items) => items.find((i) => i.t === 'frame' && i.data?.title === 'Wichtig') ?? null
const noteBleibt = (items, frame) => items.find((i) => i.t === 'sticky' && i.data?.text === 'Bleibt' && (frame === undefined || i.parent === frame)) ?? null

export const E102 = {
	id: 'E102',
	title: 'Board-Verlauf (Job 287): „History …“ speichert „after workshop“, gelöschter Frame aus dem Zustand kopiert und ins laufende Board eingefügt, „Restore as copy“ öffnet ein neues Board mit dem Frame',
	async run(t, world) {
		const board = await world.board(TITLE)
		const F = ulid()
		const N = ulid()
		const X = ulid()
		const res = await seedOps('alice', board, [
			put.frame(F, { x: 0, y: 0, w: 800, h: 600, data: { title: 'Wichtig' } }),
			put.sticky(N, { x: 40, y: 80, parent: F, data: { text: 'Bleibt' } }),
			put.sticky(X, { x: 1200, y: 0, data: { text: 'Rest' } }),
		])
		t.must(res.every((x) => x === 'ok'), '[B] Vorbedingung: Frame, Notiz und eine lose Notiz gesät (das Board wird nie leer)', res)
		const a = await world.actor('alice-history', { user: 'alice' })
		const pa = a.page
		try {
			await openBoard(a, board)

			t.step('(1) „⋯“ → „History …“')
			await menuAction(pa, 'history', { menus: BOARD_MENUS })
			t.check(await until(() => pa.locator(DIALOG).first().isVisible().catch(() => false), { timeout: 8000 }), '[U] (1) der Verlauf ist offen')
			t.check(await until(() => pa.locator('[data-knorke-hint=history-empty]').first().isVisible().catch(() => false), { timeout: 5000 }), '[U] (1) noch kein Zustand')

			t.step('(2) „after workshop“ speichern')
			await pa.locator('[data-knorke-field=history-name]').first().fill('after workshop')
			await pa.locator('[data-knorke-action=history-save]').first().click()
			const row = pa.locator('[data-knorke-list=history] [data-knorke-state]').first()
			t.check(await until(async () => /after workshop/.test(await row.textContent().catch(() => '')), { timeout: 8000 }), '[U] (2) der Zustand steht in der Liste')
			const listed = await api('alice', 'GET', `/api/v1/boards/${board}/history`)
			t.check(listed.status === 200 && listed.data?.states?.[0]?.name === 'after workshop' && listed.data.states[0].kind === 'named', '[B] (2) Route 66 nennt den benannten Zustand', listed.data)
			await pa.keyboard.press('Escape')
			t.check(await until(async () => !(await pa.locator(DIALOG).first().isVisible().catch(() => false)), { timeout: 3000 }), '[U] (2) Esc schließt den Verlauf')

			t.step('(3) F und N werden gelöscht')
			const del = await seedOps('alice', board, [{ o: 'remove', id: N }, { o: 'remove', id: F }])
			t.must(del.every((x) => x === 'ok'), '[B] (3) gelöscht', del)
			t.check(await until(async () => frameWichtig(await itemsOf(pa)) === null, { timeout: 5000 }), '[S] (3) das laufende Board hat den Frame nicht mehr')

			t.step('(4) „Open“ zeigt den Zustand schreibgeschützt')
			await menuAction(pa, 'history', { menus: BOARD_MENUS })
			await until(() => pa.locator('[data-knorke-action=history-open]').first().isVisible().catch(() => false), { timeout: 8000 })
			await pa.locator('[data-knorke-action=history-open]').first().click()
			t.check(await until(() => pa.locator('[data-knorke-banner=history]').first().isVisible().catch(() => false), { timeout: 10000 }), '[U] (4) der Hinweis „Saved state … · read-only“')
			t.check(await until(async () => frameWichtig(await itemsOf(pa).catch(() => [])) !== null, { timeout: 10000 }), '[S] (4) der Zustand zeigt den Frame')
			t.check((await K.state(pa)).uiMode === 'view', '[S] (4) schreibgeschützt (Modus view)', (await K.state(pa)).uiMode)

			t.step('(5) Strg+A, Strg+C, „Back to board“')
			await pa.mouse.click(1300, 800)
			await pa.keyboard.press('Control+a')
			const sel = await K.selection(pa)
			t.check(Array.isArray(sel) && sel.includes(F) && sel.includes(N), '[S] (5) Frame und Notiz ausgewählt', sel)
			await pa.keyboard.press('Control+c')
			await pa.locator('[data-knorke-action=history-back]').first().click()
			t.check(await until(async () => (await pa.locator('[data-knorke-banner=history]').count()) === 0, { timeout: 10000 }), '[U] (5) der Hinweis ist weg')
			t.check(await until(async () => (await K.state(pa).catch(() => ({}))).uiMode === 'edit', { timeout: 10000 }), '[S] (5) das laufende Board, Modus edit')
			t.check(frameWichtig(await itemsOf(pa)) === null, '[S] (5) noch ohne den Frame')

			t.step('(6) Strg+V fügt den Frame wieder ein')
			await pa.mouse.click(700, 450)
			await pa.keyboard.press('Control+v')
			const back = await until(async () => {
				const items = await itemsOf(pa)
				const fr = frameWichtig(items)
				return fr && noteBleibt(items, fr.id) ? fr : null
			}, { timeout: 8000 })
			t.check(!!back, '[S] (6) Frame „Wichtig“ mit Notiz „Bleibt“ ist zurück')

			t.step('(7) „Restore as copy“ öffnet ein neues Board')
			await menuAction(pa, 'history', { menus: BOARD_MENUS })
			await until(() => pa.locator('[data-knorke-action=history-restore]').first().isVisible().catch(() => false), { timeout: 8000 })
			await pa.locator('[data-knorke-action=history-restore]').first().click()
			const url = await until(() => {
				const m = /\/b\/(\d+)$/.exec(pa.url())
				return m && Number(m[1]) !== board ? Number(m[1]) : null
			}, { timeout: 10000 })
			t.check(!!url, '[U] (7) ein neues Board ist offen', pa.url())
			if (url) {
				world.boards.add(url)
				const snap = await api('alice', 'GET', `/api/v1/boards/${url}/snapshot`)
				t.check(snap.status === 200 && /^E102 Verlauf \(state \d\d\.\d\d\. \d\d:\d\d\)$/.test(snap.data?.board?.title ?? ''), '[B] (7) Titel „E102 Verlauf (state …)“', snap.data?.board?.title)
				t.check(snap.data?.board?.role === 'owner', '[B] (7) alice ist Besitzerin', snap.data?.board?.role)
				const items = snap.data?.items ?? []
				t.check(items.some((i) => i.id === F && i.t === 'frame') && items.some((i) => i.id === N && i.parent === F), '[B] (7) Frame und Notiz mit ihren ids', items.map((i) => i.id))
				await until(async () => frameWichtig(await itemsOf(pa).catch(() => [])) !== null, { timeout: 10000 })
				t.check(frameWichtig(await itemsOf(pa)) !== null, '[S] (7) die Kopie zeigt den Frame')
			}
		} finally {
			await world.drop(a)
		}
	},
}
