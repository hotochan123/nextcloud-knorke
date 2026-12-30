/**
 * SPDX-FileCopyrightText: 2026 hotochan123
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
/*
 * What the acceptance run of 0.7.0 found cut, covered or out of reach
 * (factory job 781), on a laptop 1366 × 768 (mouse, light), a tablet
 * 820 × 1180 (finger, light) and a phone 390 × 844 (finger, dark); one case
 * per device, each on a board of its own:
 *   (1) the timer dialog with a running and a paused timer: every button
 *       whole, in the window and hit at its centre, also with the German
 *       labels;
 *   (2) the session bar with private writing in a frame with a long name and
 *       a timer (phone: also beside an ended vote): the clock whole, the
 *       buttons whole, the text of private writing still seen;
 *   (3) "Vertical" while the timer runs: the last card scrolls clear of the
 *       bar, and so does the end of a sheet longer than the window, by the
 *       wheel or a finger's swipe only;
 *   (4) laptop, tablet: a new comment on an item whose right edge lies
 *       outside the view stands in the window; "Reopen", and "Cancel" and
 *       "Save" of a comment of about 1000 characters (the most one holds) are whole;
 *   (5) laptop, tablet (job 784): every entry of the comment list opens its
 *       thread beside the list, never over it, its field whole, its bubble seen;
 *   (6) phone (job 784): the compact rows of a dense spot in "Vertical": a
 *       title of one line leaves its row 48 high, a longer one takes a second
 *       line, one longer still ends in "…" and stands whole in its sheet; the
 *       name of a period stands right under the date of its first event.
 * Own board, no instance setting. Flake gate: --only E139 --repeat 3.
 * [C] session and UI, [B] the server, [D] a harness precondition.
 */
import { K, BASE, PHONE, TABLET, api, openBoard, until, seedOps, put, ulid, sleep } from '../lib/harness.mjs'
import { menuAction } from '../lib/moderation.mjs'

const LAPTOP = { width: 1366, height: 768 }
const FRAME_NAME = 'Sammlung offener Fragen aus dem Gemeinderat und der Bürgerversammlung'
const LONG = 'Mauerfall\n' + Array.from({ length: 30 }, (_, i) => `Absatz ${i + 1}: Am Abend des 9. November 1989 drängen tausende Menschen an die Grenzübergänge der geteilten Stadt.`).join(' ')
const COMMENT = Array.from({ length: 14 }, (_, i) => `Punkt ${i + 1}: Bitte die Zahlen vor der nächsten Sitzung noch einmal mit der Verwaltung prüfen.`).join(' ').slice(0, 999).trim()
/** Titles of a dense spot: one line, two lines, more than two (one with a word longer than the row). */
const DENSE = ['Auftakt', 'Schulungswoche für alle Mitarbeitenden im Haus', 'Abschlussbericht über die Zusammenlegung der beiden Kundendienststellen in Rosenheim und Traunstein samt Anhang', 'Kick-off', 'Donaudampfschifffahrtselektrizitätenhauptbetriebswerkbauunterbeamtengesellschaftsversammlung am Vormittag', 'Go-live Chat']
/** Periods starting at the first, second and fifth of them: the first two a hair narrower than the row (249 of 250 px), the last on two lines. */
const NAMES = [['2000-01-05', '2000-01-25', 'Ausweitung auf Österreich und die Schweiz', 0], ['2000-02-05', '2000-02-25', 'Ausweitung auf Österreich und die Schweiz', 1], ['2000-05-05', '2000-05-25', 'Erprobung der neuen Telefonanlage in allen Filialen Oberbayerns', 4]]
const UNIT = 80
const PAD = 48
const DE = { 'timer-pause': 'Pause', 'timer-resume': 'Weiter', 'timer-add1': '+1 Min.', 'timer-add5': '+5 Min.', 'timer-stop': 'Stopp', 'timer-start': 'Starten', 'comment-resolve': 'Wieder öffnen', 'comment-cancel-edit': 'Abbrechen', 'comment-send': 'Speichern' }
const BAR = '[data-knorke-bar=session]'
const VIEW = '[data-knorke-timeview]'
const SHEET = '[data-knorke-timeview-sheet]'

/** A screenshot into the run's output folder (KD_E2E_OUT), E139-<name>.png. */
async function shot(page, name) {
	const dir = process.env.KD_E2E_OUT
	if (dir) await page.screenshot({ path: `${dir}/E139-${name}.png` }).catch(() => {})
}

/**
 * In the page: what keeps the controls of `sel` from being whole: outside the window, cut by a box around them that
 * hides what runs over, their own text cut, or something else at their centre.
 *
 * @param {import('playwright').Page} page the page
 * @param {string} sel the controls
 * @param {boolean} [hit] ask what lies at the centre
 * @return {Promise<{n: number, bad: string[]}>} how many show, and one line per fault
 */
const whole = (page, sel, hit = true) => page.evaluate(([s, hit]) => {
	const els = [...document.querySelectorAll(s)].filter((e) => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0 })
	const bad = []
	for (const el of els) {
		const name = el.getAttribute('data-knorke-action') ?? el.className
		const r = el.getBoundingClientRect()
		if (r.left < -0.5 || r.top < -0.5 || r.right > innerWidth + 0.5 || r.bottom > innerHeight + 0.5) bad.push(`${name}: outside the window ${[r.left, r.top, r.right, r.bottom].map(Math.round)}`)
		for (const t of [el, ...el.querySelectorAll('.button-vue__text')]) if (t.scrollWidth > t.clientWidth + 1 && t.clientWidth > 0) bad.push(`${name}: text ${t.scrollWidth} in ${t.clientWidth}`)
		for (let p = el.parentElement; p; p = p.parentElement) {
			if (getComputedStyle(p).overflowX === 'visible') continue
			const b = p.getBoundingClientRect()
			if (r.left < b.left - 1 || r.right > b.right + 1) bad.push(`${name}: cut by ${p.className} ${[r.left, r.right, b.left, b.right].map(Math.round)}`)
		}
		if (hit) {
			const e = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)
			if (!e || !el.contains(e)) bad.push(`${name}: covered by ${e?.className ?? 'nothing'}`)
		}
	}
	return { n: els.length, bad }
}, [sel, hit])

/** Puts the German labels into the buttons that show (the longest an ordinary user reads). */
const german = (page, sel) => page.evaluate(([s, de]) => {
	for (const el of document.querySelectorAll(s)) {
		const text = de[el.getAttribute('data-knorke-action')]
		const span = el.querySelector('.button-vue__text')
		if (text && span) span.textContent = text
	}
}, [sel, DE])

const centre = (page, sel) => page.evaluate((s) => {
	const el = [...document.querySelectorAll(s)].find((e) => e.getBoundingClientRect().width > 0)
	if (!el) return null
	const r = el.getBoundingClientRect()
	return { x: (Math.max(r.left, 0) + Math.min(r.right, innerWidth)) / 2, y: (Math.max(r.top, 0) + Math.min(r.bottom, innerHeight)) / 2 }
}, sel)

const wholePass = (device, viewport, { touch, phone = false, scheme = 'light' }) => ({
	id: 'E139',
	...(touch ? { pass: `${viewport.width}x${viewport.height}` } : {}),
	title: `Ganz zu sehen und zu bedienen (Job 781): Timer-Dialog, Sitzungsleiste neben privatem Schreiben, Blatt über der Leiste, Kommentarfenster und -knöpfe; neben der Kommentarliste, lange Titel in „Vertical“ (Job 784); ${device}`,
	timeoutMs: 300000,
	async run(t, world) {
		const B = await world.board(`E139 Ganz ${device}`)
		const F = ulid()
		const C = ulid()
		const W = ulid()
		const N = ulid()
		const D = ulid()
		const evs = Array.from({ length: 12 }, () => ulid())
		const dense = DENSE.map(() => ulid())
		const res = await seedOps('alice', B, [
			put.frame(F, { x: 0, y: -900, w: 700, h: 500, data: { title: FRAME_NAME } }),
			put.frame(C, { x: 0, y: 0, w: 2 * PAD + 40 * UNIT, h: 420, data: { title: 'Zeitgeschichte', ch: { start: '1960', unit: 'year', scale: 'even', v: 2 } } }),
			...evs.map((id, i) => put.shape(id, {
				parent: C, x: PAD + 3 * i * UNIT, y: i % 2 ? 250 : 20, w: 184, h: 130,
				data: { kind: 'chEvent', at: `${1960 + 3 * i}-11-09`, side: i % 2 ? 'below' : 'above', text: i === 11 ? LONG : `Ereignis ${i + 1} mit einem längeren Namen`, ...(i === 11 ? { src: 'https://example.org/quelle' } : {}) },
				style: {},
			})),
			put.shape(W, { x: 0, y: 700, w: 5000, h: 200, data: { kind: 'rect', text: 'Lange Phase' }, style: { fill: '#b3e8b3' } }),
			put.sticky(N, { x: 0, y: 1000, data: { text: 'Notiz' } }),
			put.frame(D, { x: 0, y: 1500, w: 2 * PAD + 40 * UNIT, h: 420, data: { title: 'Umzug des Kundendienstes', ch: { start: '1990', unit: 'year', scale: 'even', v: 2 } } }),
			...dense.map((id, i) => put.shape(id, {
				parent: D, x: PAD + 10 * UNIT, y: i % 2 ? 250 : 20, w: 184, h: 130,
				data: { kind: 'chEvent', at: `2000-0${i + 1}-11`, side: i % 2 ? 'below' : 'above', text: DENSE[i] }, style: {},
			})),
			...NAMES.map(([from, to, text]) => put.shape(ulid(), { parent: D, x: PAD + 10 * UNIT, y: 380, w: UNIT, h: 24, data: { kind: 'chPeriod', from, to, text }, style: { fill: '#b3e8b3' } })),
		])
		t.must(res?.ok !== false, '[D] (0) Rahmen, Zeitstrahl, lange Form und Notiz angelegt', res)
		const LAST = evs[11]
		const timer = async (body) => (await api('alice', 'PUT', `/api/v1/boards/${B}/timer`, body)).status
		const a = await world.actor(`alice-whole-${viewport.width}`, { user: 'alice', touch, viewport, colorScheme: scheme })
		const p = a.page
		try {
			const cdp = touch ? await a.ctx.newCDPSession(p) : null
			const press = async (at) => {
				if (!cdp) await p.mouse.click(at.x, at.y)
				else {
					await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [at] })
					await sleep(40)
					await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
				}
				await sleep(150)
			}
			const pressOn = async (sel) => { const at = await until(() => centre(p, sel), { timeout: 5000 }); if (at) await press(at); return !!at }
			/** One step down by the wheel or a slow swipe at a point. */
			const down = async (at, dy) => {
				if (!cdp) { await p.mouse.move(at.x, at.y); await p.mouse.wheel(0, dy) } else {
					await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [at] })
					for (let i = 1; i <= 8; i++) { await sleep(20); await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: at.x, y: at.y - dy * i / 8 }] }) }
					await sleep(100)
					await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
				}
				await sleep(150)
			}
			/** Scrolls an area down to its end. */
			const toEnd = async (sel) => {
				for (let i = 0, last = -1; i < 80; i++) {
					const s = await p.evaluate((q) => { const e = document.querySelector(q); const r = e.getBoundingClientRect(); return { top: e.scrollTop, more: e.scrollHeight > e.clientHeight + 1, x: r.left + r.width / 2, y: r.top + r.height * 0.7, dy: r.height * 0.5 } }, sel)
					if (s.top === last) return s
					last = s.top
					await down({ x: s.x, y: s.y }, s.dy)
				}
				return null
			}
			const cam = async (c) => {
				await p.goto(BASE + '/status.php')
				await p.evaluate(([k, v]) => localStorage.setItem(k, v), [`knorke.cam.${B}`, JSON.stringify(c)])
				await openBoard(a, B)
				await K.waitIdle(p)
			}
			await openBoard(a, B)

			t.step('(1) der Timer-Dialog')
			t.must(await timer({ action: 'start', ms: 600000 }) === 200, '[B] (1) Timer läuft')
			t.must(await until(() => centre(p, BAR), { timeout: 5000 }), '[C] (1) die Sitzungsleiste ist da')
			await menuAction(p, 'timer-open')
			const btns = '[data-knorke-dialog=timer] [data-knorke-action^=timer-]'
			t.must(await until(async () => (await whole(p, btns)).n === 5, { timeout: 5000 }), '[C] (1) Pause, +1, +5, Stopp und Starten sind da', await whole(p, btns))
			await sleep(400)
			t.check((await whole(p, btns)).bad.length === 0, '[C] (1) läuft: jeder Knopf ganz', (await whole(p, btns)).bad)
			await german(p, btns)
			await shot(p, `${viewport.width}-timer`)
			t.check((await whole(p, btns)).bad.length === 0, '[C] (1) läuft, deutsch: jeder Knopf ganz', (await whole(p, btns)).bad)
			await pressOn('[data-knorke-action=timer-pause]')
			t.must(await until(() => centre(p, '[data-knorke-action=timer-resume]'), { timeout: 5000 }), '[C] (1) pausiert: „Resume“ ist da')
			await german(p, btns)
			const paused = await whole(p, btns)
			t.check(paused.n === 5 && paused.bad.length === 0, '[C] (1) pausiert, deutsch: jeder Knopf ganz', paused)
			await shot(p, `${viewport.width}-timer-paused`)
			await pressOn('[data-knorke-action=timer-resume]')
			await p.keyboard.press('Escape')
			await until(async () => !(await centre(p, '[data-knorke-dialog=timer]')), { timeout: 3000 })

			t.step('(2) die Sitzungsleiste neben privatem Schreiben')
			const inBar = `${BAR} .knorke-timerchip, ${BAR} button:not(.v-popper button)`
			/** The German texts of the bar beside private writing, the longest of each state. */
			const germanBar = () => p.evaluate(() => {
				const set = (q, text) => { const e = document.querySelector(q); if (e) e.textContent = text }
				set('[data-knorke-session=private] .knorke-sessionbar__word', 'Privates Schreiben')
				set('[data-knorke-action=private-reveal] .button-vue__text', 'Aufdecken')
				set('[data-knorke-action=vote-panel] .knorke-votebar__two b', 'Ergebnisse')
				set('[data-knorke-bar=session] .knorke-timerchip__paused', 'Pausiert')
				set('[data-knorke-bar=session] .knorke-timerchip--done .knorke-timerchip__clock', 'Die Zeit ist um')
			})
			const barOk = async (what, min = 56) => {
				await sleep(300)
				const w = await whole(p, inBar)
				const text = await p.evaluate(() => { const r = document.querySelector('[data-knorke-session=private] .knorke-votebar__text')?.getBoundingClientRect(); return r ? Math.round(r.width) : 0 })
				const over = await p.evaluate((s) => { const e = document.querySelector(s); return e.scrollWidth - e.clientWidth }, BAR)
				return { ok: w.bad.length === 0 && w.n >= 2 && text >= min && over <= 1, what, ...w, text, over }
			}
			const priv = await api('alice', 'PUT', `/api/v1/boards/${B}/private`, { action: 'start', frame: F })
			t.must(priv.status === 200, '[B] (2) privates Schreiben im Rahmen mit langem Namen', priv.text.slice(0, 200))
			t.must(await until(() => centre(p, '[data-knorke-session=private]'), { timeout: 5000 }), '[C] (2) die Leiste nennt es')
			const b1 = await barOk('timer')
			await shot(p, `${viewport.width}-private`)
			t.check(b1.ok, '[C] (2) Restzeit und Knöpfe ganz, der Text zum privaten Schreiben noch zu sehen', b1)
			const chip = (state) => until(() => centre(p, `${BAR} [data-knorke-timer-state=${state}]`), { timeout: 12000 })
			t.must(await timer({ action: 'pause' }) === 200 && await chip('paused'), '[C] (2) der Timer ist pausiert')
			await germanBar()
			const b3 = await barOk('paused', 70)
			await shot(p, `${viewport.width}-private-paused`)
			t.check(b3.ok, '[C] (2) pausiert, deutsch: alles ganz, „Privates Schreiben“ lesbar', b3)
			await timer({ action: 'stop' })
			t.must(await timer({ action: 'start', ms: 6000 }) === 200 && await chip('done'), '[C] (2) der Timer ist abgelaufen')
			await germanBar()
			const b4 = await barOk('done', 70)
			await shot(p, `${viewport.width}-private-done`)
			t.check(b4.ok, '[C] (2) abgelaufen, deutsch: alles ganz, „Privates Schreiben“ lesbar', b4)
			await timer({ action: 'stop' })
			t.must(await timer({ action: 'start', ms: 600000 }) === 200 && await chip('running'), '[C] (2) der Timer läuft wieder')
			await api('alice', 'PUT', `/api/v1/boards/${B}/private`, { action: 'reveal' })
			if (phone) {
				const v = await api('alice', 'POST', `/api/v1/boards/${B}/vote`, { per: 3, perItem: 1, scope: null, types: ['sticky'], minutes: 10 })
				t.must(v.status === 200, '[B] (2) Abstimmung', v.text.slice(0, 200))
				const end = await api('alice', 'PATCH', `/api/v1/boards/${B}/vote`, { action: 'end' })
				t.must(end.status === 200, '[B] (2) Abstimmung beendet', end.text.slice(0, 200))
				await api('alice', 'PUT', `/api/v1/boards/${B}/private`, { action: 'start', frame: F })
				t.must(await until(() => centre(p, `[data-knorke-session=private] ~ .knorke-votebar`), { timeout: 5000 }), '[C] (2) privates Schreiben neben den Ergebnissen')
				// the end of a vote opens its list as a sheet over the bar: a reload shows the bar alone
				await cam({ x: -100, y: -600, scale: 0.4 })
				t.must(await until(() => centre(p, `[data-knorke-session=private] ~ .knorke-votebar`), { timeout: 5000 }) && !(await centre(p, '[data-knorke-vote-panel]')), '[C] (2) neu geladen: die Leiste ohne Liste davor')
				const b2 = await barOk('timer, results')
				await shot(p, `${viewport.width}-private-results`)
				t.check(b2.ok, '[C] (2) auch neben den Ergebnissen einer Abstimmung ganz', b2)
				t.must(await timer({ action: 'pause' }) === 200 && await chip('paused'), '[C] (2) neben den Ergebnissen pausiert')
				await germanBar()
				const b5 = await barOk('paused, results')
				await shot(p, `${viewport.width}-private-results-paused`)
				t.check(b5.ok, '[C] (2) neben den Ergebnissen pausiert, deutsch: alles ganz', b5)
				await timer({ action: 'resume' })
				await api('alice', 'PUT', `/api/v1/boards/${B}/private`, { action: 'reveal' })
			}
			await until(async () => !(await centre(p, '[data-knorke-session=private]')), { timeout: 5000 })

			t.step('(3) „Vertical“ und ein Blatt über der Leiste')
			if (phone) {
				await cam({ x: -100, y: -600, scale: 0.4 })
				await press(await K.w2s(p, 300, 210))
			} else {
				await cam({ x: -60, y: -120, scale: 1 })
				await press(await K.w2s(p, 40, -18))
				await until(async () => (await K.selection(p))[0] === C, { timeout: 3000 })
				if (!(await centre(p, '[data-knorke-action=ch-lanes]'))) await pressOn('[data-knorke-section=chrono]')
				await pressOn('[data-knorke-action=ch-lanes]')
				await pressOn('[data-knorke-timeview-switch=vertical]')
			}
			t.must(await until(() => centre(p, `${VIEW}[data-knorke-timeview=vertical]`), { timeout: 5000 }), '[C] (3) „Vertical“ ist offen')
			await sleep(400)
			const end = await toEnd(VIEW)
			t.check(end?.more === true, '[D] (3) die Ansicht ist länger als das Fenster', end)
			const gap = (sel) => p.evaluate(([s, b]) => { const e = document.querySelector(s); return e ? Math.round(document.querySelector(b).getBoundingClientRect().top - e.getBoundingClientRect().bottom) : null }, [sel, BAR])
			const card = `[data-knorke-timeview-vertical] [data-knorke-timeview-event="${LAST}"]`
			t.check(await gap(card) >= 0, '[C] (3) die letzte Karte endet über der Leiste', await gap(card))
			await pressOn(card)
			t.must(await until(() => centre(p, SHEET), { timeout: 3000 }), '[C] (3) ihr Blatt ist offen')
			await sleep(400)
			t.check(Math.abs(await gap(SHEET)) <= 1, '[C] (3) das Blatt endet an der Oberkante der Leiste', await gap(SHEET))
			const sEnd = await toEnd(SHEET)
			t.check(sEnd?.more === true, '[D] (3) das Blatt ist länger als sein Platz', sEnd)
			await shot(p, `${viewport.width}-sheet`)
			const link = await whole(p, '[data-knorke-timeview-sheet-link]')
			t.check(link.n === 1 && link.bad.length === 0 && await gap('[data-knorke-timeview-sheet-link]') >= 0, '[C] (3) „Open source“ ganz und frei', link)
			t.must(await timer({ action: 'stop' }) === 200, '[B] (3) Timer aus')
			t.check(await until(() => p.evaluate(([s, b, v]) => { const y = (q) => document.querySelector(q)?.getBoundingClientRect(); return y(s).height > 0 && Math.abs((y(b)?.top ?? y(v).bottom) - y(s).bottom) <= 1 }, [SHEET, BAR, VIEW]), { timeout: 5000 }), '[C] (3) ohne Timer reicht das Blatt bis unten (Telefon: bis zur Leiste der Ergebnisse)')
			await p.keyboard.press('Escape')
			await until(async () => !(await centre(p, SHEET)), { timeout: 3000 })
			await pressOn('[data-knorke-timeview-close]')
			await until(async () => !(await centre(p, VIEW)), { timeout: 3000 })
			if (phone) {
				t.step('(6) lange Titel in den Zeilen einer dichten Stelle')
				await cam({ x: -100, y: 900, scale: 0.4 })
				await press(await K.w2s(p, 300, 1710))
				t.must(await until(() => centre(p, `${VIEW}[data-knorke-timeview=vertical][data-knorke-timeview-id="${D}"]`), { timeout: 5000 }), '[C] (6) „Vertical“ der dichten Chronik ist offen')
				await sleep(400)
				const rows = await p.evaluate((ids) => ids.map((id) => {
					const el = document.querySelector(`[data-knorke-timeview-compact][data-knorke-timeview-event="${id}"]`)
					if (!el) return null
					const b = el.querySelector('[data-knorke-timeview-title]')
					const [r, q, d] = [el, b, el.querySelector('.knorke-timeview__evdate')].map((x) => x.getBoundingClientRect())
					const g = document.createRange()
					g.selectNodeContents(b)
					const right = Math.max(...[...g.getClientRects()].map((x) => x.right))
					const st = getComputedStyle(b)
					return { h: r.height, lines: Math.round(q.height / 19), over: right - r.right, more: b.scrollHeight - b.clientHeight, dots: st.webkitLineClamp === '2' && st.display !== 'inline', date: d.top >= q.bottom - 1 && d.bottom <= r.bottom + 1 }
				}), dense)
				await shot(p, `${viewport.width}-dense`)
				t.must(rows.every(Boolean), '[D] (6) die sechs Ereignisse sind kompakte Zeilen', rows)
				t.check(rows.every((r) => r.over <= 0.5 && r.date), '[C] (6) jeder Titel endet in seiner Zeile, das Datum steht frei darunter', rows)
				t.check([0, 3, 5].every((i) => rows[i].lines === 1 && Math.abs(rows[i].h - 48) <= 1), '[C] (6) kurze Titel: eine Zeile, 48 hoch', rows)
				t.check(rows[1].lines === 2 && rows[1].more <= 1 && rows[1].h > 60, '[C] (6) der lange Titel steht ganz auf zwei Zeilen', rows[1])
				t.check([2, 4].every((i) => rows[i].lines === 2 && rows[i].more > 1 && rows[i].dots), '[C] (6) was nicht in zwei Zeilen passt, endet mit „…“', rows)
				const names = await p.evaluate((ids) => ids.map((id) => {
					const el = document.querySelector(`[data-knorke-timeview-event="${id}"]`)
					const n = el.closest('.knorke-timeview__row').querySelector('[data-knorke-timeview-bandname]')
					if (!n) return null
					const g = document.createRange()
					g.selectNodeContents(n)
					const top = Math.min(...[...g.getClientRects()].map((x) => x.top))
					return { text: n.textContent, gap: Math.round(top - el.querySelector('.knorke-timeview__evdate').getBoundingClientRect().bottom) }
				}), NAMES.map(([, , , i]) => dense[i]))
				t.check(names.every((x, i) => x !== null && x.text === NAMES[i][2] && x.gap >= 0 && x.gap <= 6), '[C] (6) der Name eines Zeitraums steht direkt unter dem Datum', names)
				await pressOn(`[data-knorke-timeview-compact][data-knorke-timeview-event="${dense[2]}"]`)
				t.must(await until(() => centre(p, SHEET), { timeout: 3000 }), '[C] (6) ein Tipp öffnet das Blatt')
				t.check((await p.locator(SHEET).innerText()).includes(DENSE[2]), '[C] (6) dort steht der ganze Titel', await p.locator(SHEET).innerText())
				return
			}

			t.step('(4) Kommentare')
			await cam({ x: -100, y: 500, scale: 1 })
			await press(await K.w2s(p, 200, 800))
			t.must(await until(async () => (await K.selection(p))[0] === W, { timeout: 3000 }), '[C] (4) die lange Form ist gewählt')
			await pressOn('[data-knorke-action=comment]')
			const box = '[data-knorke-thread=new]'
			t.must(await until(async () => (await p.locator(box).count()) === 1, { timeout: 3000 }), '[C] (4) „New comment“ ist offen')
			await sleep(300)
			await shot(p, `${viewport.width}-new-comment`)
			const nw = await whole(p, `${box}, ${box} textarea, ${box} [data-knorke-action=comment-send], ${box} [data-knorke-action=comment-close]`)
			t.check(nw.n === 4 && nw.bad.length === 0, '[C] (4) Feld, Senden und Schließen im Bild, obwohl der rechte Rand der Form außerhalb liegt', nw)
			await pressOn(`${box} [data-knorke-action=comment-close]`)

			const th = await api('alice', 'POST', `/api/v1/boards/${B}/comments`, { text: COMMENT, item: N, x: 0, y: 1000 })
			const T = th.data?.thread?.id ?? null
			t.must(th.status === 201 && T, '[B] (4) langer Kommentar an der Notiz', th.text.slice(0, 200))
			await cam({ x: -100, y: 800, scale: 1 })
			await pressOn(`[data-knorke-bubble="${T}"]`)
			const one = `[data-knorke-thread="${T}"]`
			t.must(await until(() => centre(p, one), { timeout: 5000 }), '[C] (4) der Thread ist offen')
			await pressOn(`${one} [data-knorke-action=comment-edit]`)
			const row = `${one} [data-knorke-comment-field=edit] [data-knorke-action]`
			t.must(await until(async () => (await whole(p, row)).n === 2, { timeout: 3000 }), '[C] (4) „Cancel“ und „Save“ sind da')
			await german(p, row)
			await sleep(200)
			await shot(p, `${viewport.width}-edit`)
			const ed = await whole(p, row)
			t.check(ed.bad.length === 0, '[C] (4) fast 1000 Zeichen, deutsch: „Abbrechen“ und „Speichern“ ganz', ed)
			const rowH = () => p.evaluate((s) => document.querySelector(s).getBoundingClientRect().height, `${one} [data-knorke-comment-field=edit] .knorke-commentfield__row`)
			const h1 = await rowH()
			await p.locator(`${one} [data-knorke-comment-field=edit] textarea`).fill('Kurz')
			t.check(Math.abs(await rowH() - h1) < 1, '[C] (4) die Knopfreihe behält beim Tippen ihre Höhe', [h1, await rowH()])
			await pressOn(`${one} [data-knorke-action=comment-cancel-edit]`)
			await pressOn(`${one} [data-knorke-action=comment-resolve]`)
			t.must(await until(async () => (await p.locator(`${one}[data-knorke-thread-resolved=true]`).count()) === 1, { timeout: 5000 }), '[C] (4) der Thread ist erledigt')
			await sleep(300)
			const re = `${one} [data-knorke-action=comment-resolve]`
			await german(p, re)
			await shot(p, `${viewport.width}-reopen`)
			const ro = await whole(p, `${one} .knorke-thread__head [data-knorke-action]`)
			t.check(ro.n >= 2 && ro.bad.length === 0, '[C] (4) „Wieder öffnen“ ganz, auch deutsch', ro)
			await pressOn(`${one} [data-knorke-action=comment-back]`)

			t.step('(5) die Kommentarliste bleibt neben dem Fenster ganz zu sehen')
			const ids = []
			for (let i = 0; i < 6; i++) {
				const c = await api('alice', 'POST', `/api/v1/boards/${B}/comments`, { text: `Frage ${i + 1}: ${COMMENT.slice(0, i % 2 ? 60 : 400)}`, x: 600 * i, y: 2300 + 150 * (i % 3) })
				t.must(c.status === 201 && c.data?.thread?.id, '[B] (5) Kommentar an einer freien Stelle', c.text.slice(0, 200))
				ids.push(c.data.thread.id)
			}
			const LIST = '[data-knorke-comments]'
			if (!(await centre(p, LIST))) await pressOn('[data-knorke-action=comments]')
			t.must(await until(() => centre(p, LIST), { timeout: 5000 }), '[C] (5) die Kommentarliste ist offen')
			await pressOn('[data-knorke-comments-tab=open]')
			// all six first: each one that arrives moves the others; the list is shorter than six on a laptop, so the wheel or a finger brings an entry into it
			t.must(await until(async () => (await p.locator('[data-knorke-comment-entry]').count()) === ids.length, { timeout: 5000 }), '[C] (5) alle Einträge stehen in der Liste')
			const inList = async (id) => {
				for (let i = 0; i < 20; i++) {
					const s = await p.evaluate((q) => { const e = document.querySelector(q); const l = e.closest('.knorke-comments__list').getBoundingClientRect(); const r = e.getBoundingClientRect(); return { x: l.left + l.width / 2, y: l.top + l.height / 2, dy: r.bottom > l.bottom + 1 ? 80 : r.top < l.top - 1 ? -80 : 0 } }, `[data-knorke-comment-entry="${id}"]`)
					if (s.dy === 0) return true
					await down({ x: s.x, y: s.y }, s.dy)
				}
				return false
			}
			for (const id of ids) {
				const box = `[data-knorke-thread="${id}"]`
				t.must(await inList(id), '[C] (5) der Eintrag ist in der Liste ganz zu sehen')
				await pressOn(`[data-knorke-comment-entry="${id}"]`)
				t.must(await until(() => centre(p, box), { timeout: 5000 }), '[C] (5) sein Fenster ist offen')
				await sleep(400)
				const at = await p.evaluate(([b, l, u]) => { const [q, r, o] = [b, l, u].map((x) => document.querySelector(x).getBoundingClientRect()); return { right: q.right, list: r.left, over: q.left < o.right && o.left < q.right && q.top < o.bottom && o.top < q.bottom } }, [box, LIST, `[data-knorke-bubble="${id}"]`])
				if (id === ids[0]) await shot(p, `${viewport.width}-list`)
				t.check(at.right <= at.list - 7, '[C] (5) das Fenster endet neben der Liste', at)
				t.check(!at.over, '[C] (5) seine Sprechblase bleibt frei', at)
				const w = await whole(p, `${box} textarea, ${box} [data-knorke-action=comment-send], ${box} [data-knorke-action=comment-close], ${box} [data-knorke-action=comment-resolve]`)
				t.check(w.n === 4 && w.bad.length === 0, '[C] (5) Feld, Senden, Erledigen und Schließen ganz und frei', w)
			}
		} finally {
			await world.drop(a)
		}
	},
})

export const E139 = wholePass('Laptop', LAPTOP, { touch: false })
export const E139_TABLET = wholePass('Tablet', TABLET, { touch: true })
export const E139_PHONE = wholePass('Telefon', PHONE, { touch: true, phone: true, scheme: 'dark' })
