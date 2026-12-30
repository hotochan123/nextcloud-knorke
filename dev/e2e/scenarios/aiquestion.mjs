/**
 * SPDX-FileCopyrightText: 2026 hotochan123
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
/*
 * "Change with AI" through the process text (factory job 370; the AI asks
 * back since job 364).
 *
 * E109 alice (owner) on a board of her own with a flowchart Start → Antrag
 * abgelehnt → Ende; the AI routes stubbed by page.route (state, start, the
 * done tasks; no AI provider). Steps:
 *   (1) Desktop (Chromium 1440 × 900, mouse): Ctrl+A, "Change with AI"
 *       opens the window "Process text" [data-knorke-dialog=process-text]
 *       with the field "What should change?"
 *       [data-knorke-field=process-text-ai]; the request "Teile 'Antrag
 *       abgelehnt' auf", "Change with AI" → the stubbed task answers with a
 *       question: [data-knorke-ai=change-question] shows it (markup stays
 *       text), an answer field [data-knorke-field=ai-change-answer]; the
 *       button is disabled until the answer is typed.
 *   (2) The answer typed, "Change with AI" → the POST carries prompt,
 *       question, answer and the process text of the field; the stubbed
 *       text (one step replaced by two, renumbered) lands in the field, the
 *       marks [data-knorke-ptext-diff] show the two new lines and the removed
 *       one, the preview stands below; Apply → the board has the two new
 *       shapes and no "Antrag abgelehnt"; one undo step brings it back.
 *   (3) A tablet (820 × 1180, a finger): the same up to the question; a tap
 *       into the answer field, typing, a tap on "Change with AI" sends it;
 *       the field and the button are at least 44 px high; the marks show.
 *   (4) A reload while the AI works: the window opens again and the finished
 *       text stands in the field with its marks and the preview (round 1).
 * Own board per step group, no instance setting: before E09, after E108.
 * Flake gate: --only E109 --repeat 3.
 * Factory job 369 took it out of SCENARIOS, job 370 put it back.
 *
 * Check labels start with exactly ONE owner (SPEC-M1 §9.6): [S] scene,
 * [U] the interface, [D] a harness precondition, [B] a server answer.
 */
import { K, put, ulid, seedOps, openBoard, until, itemMap, CANVAS } from '../lib/harness.mjs'

const TABLET = Object.freeze({ width: 820, height: 1180 })
const AI_ROUTE = /\/api\/v1\/boards\/\d+\/ai(\?.*)?$/
const visible = (p, sel) => p.locator(sel).first().isVisible().catch(() => false)
const QUESTION = 'In welche <b>Schritte</b> soll „Antrag abgelehnt“ geteilt werden?'

/** Selects everything with Ctrl+A on the focused canvas. */
async function selectAll(p) {
	await p.locator(CANVAS).first().focus()
	await p.keyboard.press('Control+a')
}

/** A board with Start → Antrag abgelehnt → Ende. */
async function seed(world, name) {
	const board = await world.board(name)
	const [S, X, E] = [ulid(), ulid(), ulid()]
	const res = await seedOps('alice', board, [
		put.shape(S, { x: 0, y: 0, w: 160, h: 60, data: { kind: 'terminal', text: 'Start' } }),
		put.shape(X, { x: 0, y: 160, w: 200, h: 80, data: { kind: 'rect', text: 'Antrag abgelehnt' } }),
		put.shape(E, { x: 0, y: 340, w: 160, h: 60, data: { kind: 'terminal', text: 'Ende' } }),
		put.connector(ulid(), { item: S }, { item: X }),
		put.connector(ulid(), { item: X }, { item: E }),
	])
	return { board, S, X, E, ok: res.every((x) => x === 'ok'), res }
}

/**
 * (Job 370) The AI's text: step 2 "Antrag abgelehnt" replaced by two steps,
 * the steps after it renumbered (the seeded chain has no arrow lines).
 */
function twoSteps(text) {
	return String(text ?? '').split('\n').map((l) => {
		const m = /^(\d+)\. (.*)$/.exec(l)
		if (!m) return l
		const n = Number(m[1])
		if (m[2] === 'Antrag abgelehnt') return `${n}. Ablehnung begründen\n${n + 1}. Mitarbeiter informieren`
		return n > 2 ? `${n + 1}. ${m[2]}` : l
	}).join('\n')
}

/**
 * The AI routes: the first start gets a question, the second the changed
 * process text.
 */
async function stub(page) {
	const started = []
	await page.route(AI_ROUTE, async (route) => {
		const rq = route.request()
		if (rq.method() === 'POST') {
			started.push(JSON.parse(rq.postData() || '{}'))
			return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ task: 10 + started.length }) })
		}
		if (rq.method() === 'DELETE') return route.fulfill({ status: 200, contentType: 'application/json', body: '{}' })
		const last = started.at(-1)
		const task = last ? { task: 10 + started.length, kind: 'change', status: 'done', at: started.length, mode: 'text', ids: last.ids, base: last.base } : null
		const tasks = !task ? [] : started.length === 1 ? [{ ...task, question: QUESTION }] : [{ ...task, text: twoSteps(last.text) + '\n' }]
		return route.fulfill({
			status: 200, contentType: 'application/json',
			body: JSON.stringify({ available: true, reason: null, ready: true, allowed: true, owner: true, notice: { confirmed: true }, limit: null, tasks }),
		})
	})
	return started
}

/** The texts of the shapes on the board (items() are JSON strings). */
const texts = async (p) => [...(await itemMap(p).catch(() => new Map())).values()].filter((it) => it.t === 'shape').map((it) => it.data?.text ?? '')

/** The marked lines of the window: [status, text]. */
const diffRows = (p) => p.evaluate(() => [...document.querySelectorAll('[data-knorke-ptext-diff] [data-knorke-diff]')]
	.map((li) => [li.getAttribute('data-knorke-diff'), li.querySelector('.knorke-ptext__line')?.textContent?.trim() ?? ''])).catch(() => [])

/** Up to the question of the AI: "Change with AI" of the bar, the request, the button of the window. */
async function ask(t, p, finger) {
	const go = (sel) => (finger ? p.locator(sel).first().tap() : p.locator(sel).first().click())
	await selectAll(p)
	t.must(await until(() => visible(p, '[data-knorke-action=ai-change]'), { timeout: 5000 }), '[U] Vorbedingung: „Change with AI“ in der Leiste (gestubbte KI)')
	await go('[data-knorke-action=ai-change]')
	t.check(await until(() => visible(p, '[data-knorke-dialog=process-text] [data-knorke-field=process-text-ai]'), { timeout: 8000 }), '[U] das Fenster „Process text“ mit dem Feld „What should change?“')
	const start = await p.locator('[data-knorke-field=process-text]').first().inputValue().catch(() => '')
	t.check(start.includes('Antrag abgelehnt'), '[U] der Prozesstext des Diagramms im Feld', start)
	if (finger) {
		await go('[data-knorke-field=process-text-ai]')
		await p.keyboard.type("Teile 'Antrag abgelehnt' auf")
	} else {
		await p.locator('[data-knorke-field=process-text-ai]').first().fill("Teile 'Antrag abgelehnt' auf")
	}
	await go('[data-knorke-action=process-text-ai-run]')
	t.check(await until(() => visible(p, '[data-knorke-ai=change-question]'), { timeout: 15000 }), '[U] die Frage der KI im Fenster')
	return start
}

export const E109 = {
	id: 'E109',
	title: '„Change with AI“ über den Prozesstext (Job 370): die KI fragt zurück, die Antwort geht mit Bitte, Frage und Text, der KI-Text steht markiert im Feld, Vorschau, Apply übernimmt; auf dem Tablet mit dem Finger',
	async run(t, world) {
		const d = await seed(world, 'E109 KI über Prozesstext')
		t.must(d.ok, '[B] Vorbedingung: Flussdiagramm gesät', d.res)
		const a = await world.actor('alice-rueckfrage', { user: 'alice' })
		const pa = a.page
		try {
			const started = await stub(pa)
			await openBoard(a, d.board)
			await K.waitIdle(pa)

			t.step('(1) Bitte senden, die KI fragt zurück')
			const start = await ask(t, pa, false)
			const q = await pa.locator('[data-knorke-ai=change-question]').first().innerText().catch(() => '')
			t.check(q.includes(QUESTION), '[U] (1) die Frage als Text, Markup bleibt Text', q)
			t.check(await pa.locator('[data-knorke-ai=change-question] b').count() === 0, '[U] (1) kein <b>-Element')
			t.check(await visible(pa, '[data-knorke-field=ai-change-answer]'), '[U] (1) ein Antwortfeld')
			t.check(!(await pa.locator('[data-knorke-action=process-text-ai-run]').first().isEnabled()), '[U] (1) ohne Antwort gesperrt')
			t.check(started.length === 1 && started[0].text === start.trim(), '[B] (1) der Text des Feldes im POST', started[0])

			t.step('(2) Antwort senden, KI-Text markiert im Feld, Vorschau, Apply, Undo')
			await pa.locator('[data-knorke-field=ai-change-answer]').first().fill('Ablehnung begründen und Mitarbeiter informieren')
			await pa.locator('[data-knorke-action=process-text-ai-run]').first().click()
			t.check(await until(() => started.length === 2, { timeout: 5000 }), '[B] (2) ein zweiter Start', started.length)
			const body = started[1] ?? {}
			t.check(body.prompt === "Teile 'Antrag abgelehnt' auf" && body.question === QUESTION && body.answer === 'Ablehnung begründen und Mitarbeiter informieren' && body.text === start.trim(),
				'[B] (2) Bitte, Frage, Antwort und Text im POST', body)
			t.check(await until(async () => (await pa.locator('[data-knorke-field=process-text]').first().inputValue().catch(() => '')).includes('Mitarbeiter informieren'), { timeout: 15000 }),
				'[U] (2) der KI-Text im Feld')
			const rows = await diffRows(pa)
			const of = (s) => rows.filter((r) => r[0] === s).map((r) => r[1])
			t.check(of('new').length === 2 && of('new').every((x) => /Ablehnung begründen|Mitarbeiter informieren/.test(x)) && of('removed').length === 1 && of('removed')[0].includes('Antrag abgelehnt'),
				'[U] (2) genau zwei neue Zeilen und eine entfernte markiert', rows)
			t.check(await until(() => visible(pa, '[data-knorke-process-preview=change]'), { timeout: 5000 }), '[U] (2) die Vorschau unter dem Text')
			const before = await texts(pa)
			await pa.locator('[data-knorke-action=process-text-apply]').first().click()
			t.check(await until(async () => {
				const ts = await texts(pa)
				return ts.includes('Ablehnung begründen') && ts.includes('Mitarbeiter informieren') && !ts.includes('Antrag abgelehnt')
			}, { timeout: 8000 }), '[S] (2) die zwei neuen Schritte stehen auf dem Board, „Antrag abgelehnt“ ist weg', await texts(pa))
			t.check(!(await visible(pa, '[data-knorke-dialog=process-text]')), '[U] (2) das Fenster ist zu')
			await pa.locator(CANVAS).first().focus()
			await pa.keyboard.press('Control+z')
			t.check(await until(async () => (await texts(pa)).sort().join('|') === [...before].sort().join('|'), { timeout: 8000 }), '[S] (2) ein Undo bringt das Diagramm zurück', await texts(pa))
		} finally {
			await world.drop(a)
		}

		t.step('(3) Tablet mit dem Finger')
		const d2 = await seed(world, 'E109 KI über Prozesstext, Tablet')
		t.must(d2.ok, '[B] Vorbedingung: zweites Board gesät', d2.res)
		const tb = await world.actor('alice-rueckfrage-tablet', { user: 'alice', touch: true, fine: true, viewport: TABLET })
		const pt = tb.page
		try {
			const started = await stub(pt)
			await openBoard(tb, d2.board)
			await K.waitIdle(pt)
			t.must((await K.state(pt)).uiMode === 'edit', '[D] Vorbedingung: das Tablet ist im Modus edit')
			await ask(t, pt, true)
			t.check(await until(() => visible(pt, '[data-knorke-field=ai-change-answer]'), { timeout: 15000 }), '[U] (3) das Antwortfeld auf dem Tablet')
			const box = await pt.locator('[data-knorke-field=ai-change-answer]').first().boundingBox()
			t.check(!!box && box.height >= 44, '[U] (3) das Antwortfeld ist mindestens 44 px hoch', box)
			await pt.locator('[data-knorke-field=ai-change-answer]').first().tap()
			await pt.keyboard.type('Zwei Schritte')
			const run = await pt.locator('[data-knorke-action=process-text-ai-run]').first().boundingBox()
			t.check(!!run && run.height >= 44, '[U] (3) „Change with AI“ ist mindestens 44 px hoch', run)
			await pt.locator('[data-knorke-action=process-text-ai-run]').first().tap()
			t.check(await until(() => started.length === 2 && started[1].answer === 'Zwei Schritte', { timeout: 5000 }), '[B] (3) die Antwort geht mit dem Finger raus', started.at(-1))
			t.check(await until(async () => (await diffRows(pt)).some((r) => r[0] === 'new'), { timeout: 15000 }), '[U] (3) die Markierung auf dem Tablet')
			await pt.locator('[data-knorke-action=process-text-close]').first().tap()
		} finally {
			await world.drop(tb)
		}

		t.step('(4) Neuladen, während die KI arbeitet: die fertige Antwort steht danach markiert im Feld')
		const d3 = await seed(world, 'E109 KI über Prozesstext, Neuladen')
		t.must(d3.ok, '[B] Vorbedingung: drittes Board gesät', d3.res)
		const c = await world.actor('alice-rueckfrage-reload', { user: 'alice' })
		const pc = c.page
		try {
			const started = []
			let done = false
			await pc.route(AI_ROUTE, async (route) => {
				const rq = route.request()
				if (rq.method() === 'POST') {
					started.push(JSON.parse(rq.postData() || '{}'))
					return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ task: 30 + started.length }) })
				}
				if (rq.method() === 'DELETE') return route.fulfill({ status: 200, contentType: 'application/json', body: '{}' })
				const last = started.at(-1)
				const task = last ? { task: 30 + started.length, kind: 'change', at: 1, mode: 'text', ids: last.ids, base: last.base } : null
				const tasks = !task ? [] : done ? [{ ...task, status: 'done', text: twoSteps(last.text) + '\n' }] : [{ ...task, status: 'running' }]
				return route.fulfill({
					status: 200, contentType: 'application/json',
					body: JSON.stringify({ available: true, reason: null, ready: true, allowed: true, owner: true, notice: { confirmed: true }, limit: null, tasks }),
				})
			})
			await openBoard(c, d3.board)
			await K.waitIdle(pc)
			await selectAll(pc)
			t.must(await until(() => visible(pc, '[data-knorke-action=ai-change]'), { timeout: 5000 }), '[U] Vorbedingung: „Change with AI“ in der Leiste')
			await pc.locator('[data-knorke-action=ai-change]').first().click()
			await pc.locator('[data-knorke-field=process-text-ai]').first().fill('Teile in Ablehnung begründen und Mitarbeiter informieren')
			await pc.locator('[data-knorke-action=process-text-ai-run]').first().click()
			t.must(await until(() => started.length === 1, { timeout: 5000 }), '[B] Vorbedingung: die Aufgabe ist gestartet')
			t.check(await until(() => visible(pc, '[data-knorke-ai=change-working]'), { timeout: 5000 }), '[U] (4) „AI is working …“')
			done = true
			await openBoard(c, d3.board)
			await K.waitIdle(pc)
			t.check(await until(() => visible(pc, '[data-knorke-dialog=process-text]'), { timeout: 10000 }), '[U] (4) nach dem Neuladen öffnet das Fenster wieder')
			t.check(await until(async () => (await pc.locator('[data-knorke-field=process-text]').first().inputValue().catch(() => '')).includes('Mitarbeiter informieren'), { timeout: 10000 }),
				'[U] (4) die fertige Antwort steht im Feld', await pc.locator('[data-knorke-field=process-text]').first().inputValue().catch(() => ''))
			t.check(await until(async () => (await diffRows(pc)).filter((r) => r[0] === 'new').length === 2, { timeout: 5000 }), '[U] (4) die Markierung mit zwei neuen Zeilen', await diffRows(pc))
			t.check(await until(() => visible(pc, '[data-knorke-process-preview=change]'), { timeout: 5000 }), '[U] (4) die Vorschau')
			t.check(await until(() => visible(pc, '[data-knorke-action=process-text-apply]'), { timeout: 5000 }), '[U] (4) Apply bereit')
		} finally {
			await world.drop(c)
		}
	},
}
