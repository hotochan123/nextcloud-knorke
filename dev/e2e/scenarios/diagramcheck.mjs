/**
 * SPDX-FileCopyrightText: 2026 hotochan123
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
/*
 * "Check diagram" (factory job 360).
 *
 * E106 alice (owner) on a board of her own with a BPMN diagram: start S →
 * exclusive gateway X ("ja" → task A, "nein" → task B) → parallel join J →
 * end E, sequence flows. Steps:
 *   (1) Desktop (Chromium 1440 × 900, mouse): Ctrl+A, "Check diagram" in the
 *       context bar → the panel [data-knorke-check] with an entry deadlock
 *       (grade error) at J; marks at the shapes (__knorke.checkMarks()
 *       holds J); no /sync with ops since the click.
 *   (2) A click on the entry: the camera moves and the search frame stands
 *       around J (__knorke.searchHit()).
 *   (3) A second tab of alice on the board sees no marks.
 *   (4) × closes the panel and the marks go.
 *   (5) (job 370) with the AI routes stubbed by page.route (state
 *       available; no AI provider) Ctrl+A shows "Check diagram" and
 *       "Change with AI" ([data-knorke-action=ai-change]) again; no AI task
 *       starts by itself. (Job 369 had frozen it; before that its preview
 *       warned of the lost "nein" arrow.)
 *   (6) A tablet (820 × 1180, a finger): Ctrl+A, a tap on "Check diagram",
 *       the entry and the head's buttons at least 44 px, a tap on the entry
 *       shows J; × closes.
 *   (7) (job 366) carol, who may only view the board, on the tablet with a
 *       finger: no context bar, "⋯ → Check diagram" (tapped) checks the
 *       whole board: the panel with the entry deadlock and the mark at J;
 *       "⋯ → Process text": the window with the board's text, "Copy" and
 *       "Save in Files", no "As note on the board", no "Preview"; no op sent.
 * Own board (one for all steps), no instance setting: before E09, after E105.
 * Flake gate: --only E106 --repeat 3.
 *
 * Check labels start with exactly ONE owner (SPEC-M1 §9.6): [S] scene,
 * [U] the interface, [D] a harness precondition, [B] a server answer.
 */
import { K, api, put, ulid, seedOps, openBoard, until, sleep, CANVAS } from '../lib/harness.mjs'
import { BOARD_MENUS, menuAction } from '../lib/moderation.mjs'

const TABLET = Object.freeze({ width: 820, height: 1180 })
const AI_ROUTE = /\/api\/v1\/boards\/\d+\/ai(\?.*)?$/
const marks = (p) => p.evaluate(() => window.__knorke.checkMarks?.() ?? []).catch(() => [])
const hit = (p) => p.evaluate(() => window.__knorke.searchHit?.() ?? null).catch(() => null)
const visible = (p, sel) => p.locator(sel).first().isVisible().catch(() => false)
const SEQ = { stroke: '#1a1a1a', strokeWidth: 2, dash: 'solid', startCap: 'none', endCap: 'triangle' }

/** Selects everything with Ctrl+A on the focused canvas. */
async function selectAll(p) {
	await p.locator(CANVAS).first().focus()
	await p.keyboard.press('Control+a')
}

export const E106 = {
	id: 'E106',
	title: 'Diagramm prüfen (Job 360): ein exklusiver Split mit parallelem Join meldet einen Deadlock im Panel und mit Marken nur auf dem eigenen Schirm, ein Klick zeigt die Form, × schließt; (Job 369) kein „Change with AI“ in der Leiste trotz verfügbarer KI; auf dem Tablet mit dem Finger; (Job 366) eine Betrachterin prüft über „⋯“ das ganze Board und holt den Prozesstext ohne Notiz',
	async run(t, world) {
		const board = await world.board('E106 Diagramm prüfen')
		const [S, X, A, B, J, E] = [ulid(), ulid(), ulid(), ulid(), ulid(), ulid()]
		const conns = [[S, X, ''], [X, A, 'ja'], [X, B, 'nein'], [A, J, ''], [B, J, ''], [J, E, '']].map(([f, to, label]) => [ulid(), f, to, label])
		const res = await seedOps('alice', board, [
			put.shape(S, { x: 0, y: 128, w: 64, h: 64, data: { kind: 'bpmnStart', text: '' } }),
			put.shape(X, { x: 140, y: 120, w: 80, h: 80, data: { kind: 'bpmnExclusive', text: 'Resturlaub ausreichend?' } }),
			put.shape(A, { x: 300, y: 0, w: 180, h: 120, data: { kind: 'bpmnTask', text: 'Genehmigen' } }),
			put.shape(B, { x: 300, y: 220, w: 180, h: 120, data: { kind: 'bpmnTask', text: 'Ablehnen' } }),
			put.shape(J, { x: 560, y: 120, w: 80, h: 80, data: { kind: 'bpmnParallel', text: '' } }),
			put.shape(E, { x: 720, y: 128, w: 64, h: 64, data: { kind: 'bpmnEnd', text: '' } }),
			...conns.map(([c, f, to, label]) => put.connector(c, { item: f }, { item: to }, { data: label ? { label } : {}, style: SEQ })),
		])
		t.must(res.every((x) => x === 'ok'), '[B] Vorbedingung: BPMN-Diagramm gesät', res)
		const a = await world.actor('alice-pruefen', { user: 'alice' })
		const pa = a.page
		// (5) the AI routes: ready, the notice confirmed; after the start the done task with the answer and the client's own base
		let started = null
		let aiStates = 0
		await pa.route(AI_ROUTE, async (route) => {
			const rq = route.request()
			if (rq.method() === 'POST') {
				started = JSON.parse(rq.postData() || '{}')
				return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ task: 9 }) })
			}
			if (rq.method() === 'DELETE') return route.fulfill({ status: 200, contentType: 'application/json', body: '{}' })
			aiStates++
			const tasks = started ? [{
				task: 9, kind: 'change', status: 'done', at: 1, mode: 'shapes', ids: started.ids, base: started.base,
				change: {
					nodes: [{ ref: S, type: 'bpmnStart', text: '' }, { ref: X, type: 'bpmnExclusive', text: 'Resturlaub ausreichend?' },
						{ ref: A, type: 'bpmnTask', text: 'Genehmigen' }, { ref: J, type: 'bpmnParallel', text: '' }, { ref: E, type: 'bpmnEnd', text: '' }],
					edges: [{ from: 0, to: 1, label: '' }, { from: 1, to: 2, label: 'ja' }, { from: 2, to: 3, label: '' }, { from: 3, to: 4, label: '' }],
				},
			}] : []
			return route.fulfill({
				status: 200, contentType: 'application/json',
				body: JSON.stringify({ available: true, reason: null, ready: true, allowed: true, owner: true, notice: { confirmed: true }, limit: null, tasks }),
			})
		})
		try {
			await openBoard(a, board)
			await K.waitIdle(pa)

			t.step('(1) Strg+A, „Check diagram“')
			await selectAll(pa)
			t.must(await until(() => visible(pa, '[data-knorke-action=check-diagram]'), { timeout: 5000 }), '[U] Vorbedingung: „Check diagram“ in der Kontextleiste')
			const t0 = Date.now()
			await pa.locator('[data-knorke-action=check-diagram]').first().click()
			const entry = '[data-knorke-check-entry][data-knorke-check-rule=deadlock]'
			t.check(await until(() => visible(pa, entry), { timeout: 8000 }), '[U] (1) das Panel mit dem Eintrag „deadlock“')
			t.check(await pa.locator(entry).first().getAttribute('data-knorke-check-grade') === 'error', '[U] (1) Grad error')
			t.check(await until(async () => (await marks(pa)).includes(J), { timeout: 5000 }), '[S] (1) eine Marke an J', await marks(pa))
			await sleep(1500)
			t.check(a.trace.filter((x) => x.at >= t0 && x.ops > 0).length === 0, '[S] (1) die Prüfung schickt keine Op', a.trace.filter((x) => x.at >= t0 && x.ops > 0))

			t.step('(2) Klick auf den Eintrag')
			const cam0 = await K.camera(pa)
			await pa.locator(entry).first().click()
			t.check(await until(async () => (await hit(pa)) === J, { timeout: 5000 }), '[S] (2) der Rahmen der Suche steht um J', await hit(pa))
			const cam1 = await K.camera(pa)
			t.check(cam1.x !== cam0.x || cam1.y !== cam0.y || cam1.scale !== cam0.scale, '[S] (2) die Kamera hat sich bewegt', { cam0, cam1 })

			t.step('(3) ein zweiter Tab sieht keine Marken')
			const a2 = await world.actor('alice-pruefen-2', { user: 'alice' })
			try {
				await openBoard(a2, board)
				await K.waitIdle(a2.page)
				t.check((await marks(a2.page)).length === 0 && !(await visible(a2.page, '[data-knorke-check]')), '[S] (3) keine Marken, kein Panel im zweiten Tab')
			} finally {
				await world.drop(a2)
			}

			t.step('(4) × schließt Panel und Marken')
			await pa.locator('[data-knorke-action=check-close]').first().click()
			t.check(await until(async () => !(await visible(pa, '[data-knorke-check]')) && (await marks(pa)).length === 0, { timeout: 5000 }), '[S] (4) Panel und Marken weg')

			// job 370: "Change with AI" is back for BPMN and flowcharts (through the process text); nothing starts by itself
			t.step('(5) „Change with AI“ in der Leiste, weil die KI verfügbar ist; keine Aufgabe startet von selbst')
			await selectAll(pa)
			t.must(await until(() => visible(pa, '[data-knorke-action=check-diagram]'), { timeout: 5000 }), '[U] Vorbedingung: „Check diagram“ in der Leiste')
			t.must(await until(() => aiStates > 0, { timeout: 5000 }), '[B] Vorbedingung: der KI-Zustand (gestubbt, verfügbar) wurde geholt', aiStates)
			t.check(await until(() => visible(pa, '[data-knorke-action=ai-change]'), { timeout: 5000 }), '[U] (5) Knopf „Change with AI“ bei einem BPMN-Diagramm')
			t.check(started === null, '[B] (5) keine KI-Aufgabe gestartet', started)
		} finally {
			await world.drop(a)
		}

		t.step('(6) Tablet mit dem Finger')
		const tb = await world.actor('alice-pruefen-tablet', { user: 'alice', touch: true, fine: true, viewport: TABLET })
		const pt = tb.page
		try {
			await openBoard(tb, board)
			await K.waitIdle(pt)
			t.must((await K.state(pt)).uiMode === 'edit', '[D] Vorbedingung: das Tablet ist im Modus edit')
			await selectAll(pt)
			t.must(await until(() => visible(pt, '[data-knorke-action=check-diagram]'), { timeout: 5000 }), '[U] Vorbedingung: „Check diagram“ auf dem Tablet')
			await pt.locator('[data-knorke-action=check-diagram]').first().tap()
			const entry = '[data-knorke-check-entry][data-knorke-check-rule=deadlock]'
			t.check(await until(() => visible(pt, entry), { timeout: 8000 }), '[U] (6) das Panel mit dem Eintrag')
			const box = await pt.locator(entry).first().boundingBox()
			t.check(!!box && box.height >= 44, '[U] (6) der Eintrag ist mindestens 44 px hoch', box)
			for (const k of ['check-again', 'check-close']) {
				const b = await pt.locator(`[data-knorke-action=${k}]`).first().boundingBox()
				t.check(!!b && b.width >= 44 && b.height >= 44, `[U] (6) ${k} ist mindestens 44 × 44 px`, b)
			}
			await pt.locator(entry).first().tap()
			t.check(await until(async () => (await hit(pt)) === J, { timeout: 5000 }), '[S] (6) ein Tipp zeigt J', await hit(pt))
			await pt.locator('[data-knorke-action=check-close]').first().tap()
			t.check(await until(async () => !(await visible(pt, '[data-knorke-check]')) && (await marks(pt)).length === 0, { timeout: 5000 }), '[S] (6) × schließt')
		} finally {
			await world.drop(tb)
		}

		t.step('(7) carol (nur Ansehen) auf dem Tablet: „⋯ → Check diagram“ und „⋯ → Process text“ für das ganze Board')
		const sh = await api('alice', 'PUT', `/api/v1/boards/${board}/shares`, { shares: [{ kind: 'user', id: 'carol', role: 'view' }] })
		t.must(sh.status === 200, '[B] Vorbedingung: Board mit carol (view) geteilt', sh.status)
		const cv = await world.actor('carol-pruefen-tablet', { user: 'carol', touch: true, fine: true, viewport: TABLET })
		const pc = cv.page
		try {
			await openBoard(cv, board)
			await K.waitIdle(pc)
			t.must((await K.state(pc)).uiMode === 'view', '[D] (7) Vorbedingung: carol im Modus view', await K.state(pc))
			t.check(!(await visible(pc, '[data-knorke-action=check-diagram]')), '[U] (7) keine Kontextleiste für carol')
			const t0 = Date.now()
			await pc.locator('[data-knorke-menu=board] button').first().tap()
			t.must(await until(() => visible(pc, '[data-knorke-action=check-board]'), { timeout: 5000 }), '[U] (7) „Check diagram“ im Menü „⋯“')
			await pc.locator('[data-knorke-action=check-board]:visible').first().tap()
			const entry = '[data-knorke-check-entry][data-knorke-check-rule=deadlock]'
			t.check(await until(() => visible(pc, entry), { timeout: 8000 }), '[U] (7) das Panel mit dem Eintrag „deadlock“')
			t.check(await until(async () => (await marks(pc)).includes(J), { timeout: 5000 }), '[S] (7) eine Marke an J', await marks(pc))
			await pc.locator('[data-knorke-action=check-close]').first().tap()
			await menuAction(pc, 'process-text-board', { menus: BOARD_MENUS })
			const field = '[data-knorke-field=process-text]'
			t.check(await until(async () => /Genehmigen/.test(await pc.locator(field).first().inputValue().catch(() => '')), { timeout: 8000 }), '[U] (7) das Fenster mit dem Text des Boards', await pc.locator(field).first().inputValue().catch(() => null))
			t.check(await visible(pc, '[data-knorke-action=process-text-copy]') && await visible(pc, '[data-knorke-action=process-text-save]'), '[U] (7) „Copy“ und „Save in Files“')
			t.check(!(await visible(pc, '[data-knorke-action=process-text-note]')) && !(await visible(pc, '[data-knorke-action=process-text-preview]')), '[U] (7) kein „As note on the board“, kein „Preview“')
			await pc.locator(field).first().fill('Prozess\n1. Start\n2. Ende\n')
			t.check(!(await visible(pc, '[data-knorke-action=process-text-preview]')) && !(await visible(pc, '[data-knorke-action=process-text-apply]')), '[U] (7) auch nach dem Tippen kein „Preview“ und kein „Apply“')
			await pc.locator('[data-knorke-action=process-text-close]').first().tap()
			await sleep(1000)
			t.check(cv.trace.filter((x) => x.at >= t0 && x.ops > 0).length === 0, '[S] (7) carol schickt keine Op', cv.trace.filter((x) => x.at >= t0 && x.ops > 0))
		} finally {
			await world.drop(cv)
		}
	},
}
