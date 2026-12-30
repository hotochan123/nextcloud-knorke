/**
 * SPDX-FileCopyrightText: 2026 hotochan123
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
/*
 * Process text ⇔ diagram (factory job 361).
 *
 * E107 alice (owner) on an empty board of her own. Steps:
 *   (1) Desktop (Chromium 1440 × 900, mouse): "⋯ → Insert → Process text …",
 *       the leave request typed in, "Preview" shows the new diagram, "Insert"
 *       lays out a pool with three lanes and seven shapes.
 *   (2) Ctrl+A, "Process text" in the context bar: the field holds exactly
 *       the text that was inserted (in the language of alice: English words).
 *   (3) "Copy" says so; "As note on the board" puts one note with the text.
 *   (4) "Save in Files" twice: Knorke/<name>.md and Knorke/<name> (2).md, both
 *       readable by alice over WebDAV with the text (the folder is deleted
 *       before and after).
 *   (5) A step added to the text: "Preview" shows one new shape, "Apply",
 *       and the text of the diagram has the step.
 *   (6) "Create with AI" (routes stubbed by page.route, as E106), shape
 *       "Process (BPMN)": below the preview [data-knorke-ai-compare=panel]
 *       with the prompt, the text of the answer and the result of the check.
 *   (7) A tablet (820 × 1180, a finger): Ctrl+A, a tap on "Process text", the
 *       window's buttons at least 44 px high, a tap on "Close".
 * Own board (one for all steps), no instance setting: before E09, after E106.
 * Flake gate: --only E107 --repeat 3.
 *
 * Check labels start with exactly ONE owner (SPEC-M1 §9.6): [S] scene,
 * [U] the interface, [D] a harness precondition, [B] a server answer.
 */
import { K, BASE, passOf, openBoard, itemMap, until, sleep, CANVAS } from '../lib/harness.mjs'
import { BOARD_MENUS, menuAction } from '../lib/moderation.mjs'

const TABLET = Object.freeze({ width: 820, height: 1180 })
const AI_ROUTE = /\/api\/v1\/boards\/\d+\/ai(\?.*)?$/
const visible = (p, sel) => p.locator(sel).first().isVisible().catch(() => false)
const FIELD = '[data-knorke-field=process-text]'
const DIALOG = '[data-knorke-dialog=process-text]'

const LEAVE = `Process "Leave request"
1. Start (Role: Employee)
2. Fill in the request (Role: Employee)
3. Decision "Enough days left?" (Role: Team lead)
  yes → 4
  no → 7
4. Approve (Role: Team lead)
5. Enter the leave (Role: HR)
6. End (Role: HR)
7. Reject (Role: Team lead)
  → 6
`
const MORE = LEAVE.replace('4. Approve (Role: Team lead)\n', '4. Approve (Role: Team lead)\n5. Tell the employee (Role: Team lead)\n')
	.replace('5. Enter the leave', '6. Enter the leave').replace('6. End', '7. End').replace('7. Reject', '8. Reject').replace('  no → 7', '  no → 8').replace('  → 6\n', '  → 7\n')

/** WebDAV of alice's files (Basic auth from Node). */
async function dav(method, path) {
	const r = await fetch(BASE + '/remote.php/dav/files/alice/' + path, {
		method, headers: { Authorization: 'Basic ' + Buffer.from('alice:' + passOf('alice')).toString('base64') },
	})
	return { status: r.status, text: await r.text().catch(() => '') }
}

/** Selects everything with Ctrl+A on the focused canvas. */
async function selectAll(p) {
	await p.locator(CANVAS).first().focus()
	await p.keyboard.press('Control+a')
}

const all = async (p) => [...(await itemMap(p)).values()]
const toastText = (p, hook) => p.locator(`[data-knorke-toast=${hook}]`).last().textContent().catch(() => '')

export const E107 = {
	id: 'E107',
	title: 'Prozesstext (Job 361): ein Text wird über „Insert → Process text …“ ein Pool mit Bahnen, „Process text“ zeigt genau diesen Text, kopiert, als Notiz, zweimal in Dateien (zweite mit „(2)“), ein ergänzter Schritt aktualisiert das Diagramm; nach „Create with AI“ stehen Eingabe, Text und Prüfung nebeneinander; auf dem Tablet mit dem Finger',
	async run(t, world) {
		const board = await world.board('E107 Prozesstext')
		await dav('DELETE', 'Knorke')
		const a = await world.actor('alice-prozesstext', { user: 'alice' })
		const pa = a.page
		let started = null
		await pa.route(AI_ROUTE, async (route) => {
			const rq = route.request()
			if (rq.method() === 'POST') {
				started = JSON.parse(rq.postData() || '{}')
				return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ task: 9 }) })
			}
			if (rq.method() === 'DELETE') return route.fulfill({ status: 200, contentType: 'application/json', body: '{}' })
			const tasks = started ? [{
				task: 9, kind: 'diagram', status: 'done', at: 1, shape: 'process',
				flow: {
					nodes: [{ type: 'start', text: '', lane: 0 }, { type: 'task', text: 'Check the order', lane: 0 }, { type: 'exclusive', text: 'In stock?', lane: 0 }, { type: 'task', text: 'Ship', lane: 1 }, { type: 'end', text: '', lane: 1 }],
					edges: [{ from: 0, to: 1 }, { from: 1, to: 2 }, { from: 2, to: 3, label: 'yes' }, { from: 3, to: 4 }],
					lanes: ['Sales', 'Warehouse'],
					title: 'Order',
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

			t.step('(1) „⋯ → Insert → Process text …“, Vorschau, Einfügen')
			await menuAction(pa, 'insert-process-text', { menus: BOARD_MENUS })
			t.must(await until(() => visible(pa, FIELD), { timeout: 8000 }), '[U] Vorbedingung: das Fenster „Process text“')
			await pa.locator(FIELD).first().fill(LEAVE)
			await pa.locator('[data-knorke-action=process-text-preview]').first().click()
			t.check(await until(() => visible(pa, '[data-knorke-process-preview=flow]'), { timeout: 5000 }), '[U] (1) die Vorschau des neuen Diagramms')
			await pa.locator('[data-knorke-action=process-text-apply]').first().click()
			t.check(await until(async () => !(await visible(pa, DIALOG)), { timeout: 5000 }), '[U] (1) das Fenster schließt')
			const shapes = async () => (await all(pa)).filter((it) => it.t === 'shape')
			t.check(await until(async () => (await shapes()).length === 7, { timeout: 5000 }), '[S] (1) sieben Formen', (await shapes()).length)
			const pool = (await all(pa)).find((it) => it.t === 'frame')
			t.check(!!pool && Object.keys(pool.data?.lanes ?? {}).length === 3 && pool.data?.title === 'Leave request', '[S] (1) ein Pool mit drei Bahnen und dem Titel', pool?.data)

			t.step('(2) Strg+A, „Process text“ zeigt genau den Text')
			await K.waitIdle(pa)
			await selectAll(pa)
			t.must(await until(() => visible(pa, '[data-knorke-action=process-text]'), { timeout: 5000 }), '[U] Vorbedingung: „Process text“ in der Kontextleiste')
			await pa.locator('[data-knorke-action=process-text]').first().click()
			t.must(await until(() => visible(pa, FIELD), { timeout: 8000 }), '[U] Vorbedingung: das Fenster')
			t.check(await pa.locator(FIELD).first().inputValue() === LEAVE, '[U] (2) der Text des Diagramms ist der eingefügte', await pa.locator(FIELD).first().inputValue())

			t.step('(3) Kopieren, als Notiz')
			await pa.locator('[data-knorke-action=process-text-copy]').first().click()
			t.check(await until(() => visible(pa, '[data-knorke-toast=process-text-copied]'), { timeout: 5000 }), '[U] (3) „Process text copied“')
			const n0 = (await all(pa)).length
			await pa.locator('[data-knorke-action=process-text-note]').first().click()
			t.check(await until(async () => (await all(pa)).some((it) => it.t === 'sticky' && it.data?.text === LEAVE.replace(/\n$/, '')), { timeout: 5000 }), '[S] (3) eine Notiz mit dem Text')
			t.check((await all(pa)).length === n0 + 1, '[S] (3) genau ein Objekt mehr')

			t.step('(4) zweimal in Dateien speichern')
			// the window stays open after the note
			t.must(await visible(pa, FIELD), '[U] Vorbedingung: das Fenster ist noch offen')
			const paths = []
			for (let k = 0; k < 2; k++) {
				await pa.locator('[data-knorke-action=process-text-save]').first().click()
				t.check(await until(async () => (await pa.locator('[data-knorke-toast=process-text-saved]').count()) > k, { timeout: 8000 }), `[U] (4) gespeichert (${k + 1})`)
				paths.push(((await toastText(pa, 'process-text-saved')) ?? '').replace(/^.*: /, '').trim())
			}
			t.check(/^Knorke\/.+\.md$/.test(paths[0]) && paths[1] === paths[0].replace(/\.md$/, ' (2).md'), '[U] (4) der zweite Name mit „(2)“', paths)
			for (const p of paths) {
				const r = await dav('GET', p.split('/').map(encodeURIComponent).join('/'))
				t.check(r.status === 200 && r.text === LEAVE, `[B] (4) ${p} per WebDAV lesbar mit dem Text`, { status: r.status, text: r.text.slice(0, 80) })
			}

			t.step('(5) ein Schritt dazu: Vorschau, Apply')
			await pa.locator(FIELD).first().fill(MORE)
			await pa.locator('[data-knorke-action=process-text-preview]').first().click()
			t.check(await until(async () => (await pa.locator('[data-knorke-process-preview=change] [data-knorke-ai-status=new]').count()) >= 1, { timeout: 5000 }), '[U] (5) die Vorschau zeigt den neuen Schritt')
			// (round 1) with Preview and Apply no label of a button is cut
			const cut = await pa.evaluate((sel) => [...document.querySelectorAll(sel + ' button')].filter((b) => b.offsetParent !== null)
				.map((b) => b.querySelector('.button-vue__text') ?? b).filter((x) => x.scrollWidth > x.clientWidth + 1).map((x) => x.textContent.trim()), DIALOG)
			t.check(cut.length === 0, '[U] (5) keine Knopfbeschriftung abgeschnitten', cut)
			await pa.locator('[data-knorke-action=process-text-apply]').first().click()
			t.check(await until(async () => (await shapes()).length === 8, { timeout: 5000 }), '[S] (5) acht Formen')
			t.check((await shapes()).some((it) => it.data?.text === 'Tell the employee'), '[S] (5) der neue Schritt steht im Diagramm')
			await K.waitIdle(pa)
			await selectAll(pa)
			await pa.locator('[data-knorke-action=process-text]').first().click()
			t.must(await until(() => visible(pa, FIELD), { timeout: 8000 }), '[U] Vorbedingung: das Fenster')
			t.check((await pa.locator(FIELD).first().inputValue()) === MORE, '[U] (5) der Text des Diagramms ist der geänderte', await pa.locator(FIELD).first().inputValue())
			await pa.locator('[data-knorke-action=process-text-close]').first().click()

			t.step('(6) „Create with AI“: Eingabe, Text und Prüfung nebeneinander')
			await pa.keyboard.press('Escape')
			t.must(await until(() => visible(pa, '[data-knorke-tool=ai]'), { timeout: 5000 }), '[U] Vorbedingung: „Create with AI“ (gestubbte KI)')
			await pa.locator('[data-knorke-tool=ai]').first().click()
			await pa.locator('[data-knorke-ai-shape=process]').first().click()
			await pa.locator('[data-knorke-field=ai-prompt]').first().fill('An order is checked; if it is in stock the warehouse ships it.')
			await pa.locator('[data-knorke-action=ai-diagram-create]').first().click()
			t.check(await until(() => visible(pa, '[data-knorke-ai-compare=panel]'), { timeout: 15000 }), '[U] (6) der Vergleich unter der Vorschau')
			const prose = await pa.locator('[data-knorke-ai-compare=prose]').first().textContent().catch(() => '')
			const text = await pa.locator('[data-knorke-ai-compare=text]').first().textContent().catch(() => '')
			t.check(/An order is checked/.test(prose ?? ''), '[U] (6) links die Eingabe', prose)
			t.check(/^Process "Order"\n1\. Start \(Role: Sales\)\n/.test(text ?? '') && /In stock\?/.test(text ?? ''), '[U] (6) rechts der Text des Ergebnisses', text)
			t.check(await pa.locator('[data-knorke-ai-compare=entry][data-knorke-check-grade=error]').count() >= 1, '[U] (6) die Prüfung meldet die Entscheidung mit einem Ausgang')
			await pa.locator('[data-knorke-action=ai-diagram-cancel]').first().click()
		} finally {
			await world.drop(a)
		}

		t.step('(7) Tablet mit dem Finger')
		const tb = await world.actor('alice-prozesstext-tablet', { user: 'alice', touch: true, fine: true, viewport: TABLET })
		const pt = tb.page
		try {
			await openBoard(tb, board)
			await K.waitIdle(pt)
			t.must((await K.state(pt)).uiMode === 'edit', '[D] Vorbedingung: das Tablet ist im Modus edit')
			await selectAll(pt)
			t.must(await until(() => visible(pt, '[data-knorke-action=process-text]'), { timeout: 5000 }), '[U] Vorbedingung: „Process text“ auf dem Tablet')
			await pt.locator('[data-knorke-action=process-text]').first().tap()
			t.check(await until(() => visible(pt, FIELD), { timeout: 8000 }), '[U] (7) das Fenster')
			for (const k of ['process-text-copy', 'process-text-note', 'process-text-save', 'process-text-close']) {
				const b = await pt.locator(`[data-knorke-action=${k}]`).first().boundingBox()
				t.check(!!b && b.height >= 44, `[U] (7) ${k} ist mindestens 44 px hoch`, b)
			}
			await pt.locator('[data-knorke-action=process-text-close]').first().tap()
			t.check(await until(async () => !(await visible(pt, DIALOG)), { timeout: 5000 }), '[U] (7) „Close“ schließt')
			await sleep(200)
		} finally {
			await world.drop(tb)
			await dav('DELETE', 'Knorke')
		}
	},
}
