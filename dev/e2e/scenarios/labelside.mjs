/**
 * SPDX-FileCopyrightText: 2026 hotochan123
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
/*
 * The label of a gateway gives way to its own exit (factory job 365).
 *
 * E110 alice on a board of her own: a gateway G "Genehmigt?" (50 × 50 at
 * 300, 200) and a rectangle T straight below it. Steps:
 *   (1) Tool connector (L), drag from G to T: a connector leaves G at the
 *       bottom; G's data.labelSide is no longer below (above or beside),
 *       also at the server.
 *   (2) A click on the middle of the label where it stands now selects G
 *       (index box and hit test follow the side).
 *   (3) Context bar, colour dot, tab Text, "Label": Below pins it: data.labelPin
 *       on, no data.labelSide.
 *   (4) G moves to the right with the arrow key (an own edit): the label
 *       stays below, still pinned.
 * Own board, no instance setting: before E09, after E109.
 * Flake gate: --only E110 --repeat 3.
 *
 * E111 (factory job 367) alice on a board of her own: a task H "Rechnung
 * prüfen" (120 × 80 at 200, 200), a boundary event E "Betrag falsch"
 * (36 × 36) centred on its bottom edge, a rectangle T far below. Steps:
 *   (1) Tool connector (L), drag from E to T: no unslid place is free (exit
 *       below, task above and beside), so the label slides: data.labelShift
 *       is set, also at the server, and a click on the middle of the label
 *       where it stands selects E.
 *   (2) Context bar, colour dot, tab Text, "Label": Left pins the side; the
 *       label slides down along it (data.labelSide left, data.labelShift
 *       > 0), below the task box, also at the server.
 * Own board, no instance setting: after E110, before E09.
 * Flake gate: --only E111 --repeat 3.
 *
 * Check labels start with exactly ONE owner (SPEC-M1 §9.6): [S] scene,
 * [U] the interface, [D] a harness precondition, [B] a server answer.
 */
import { K, CANVAS, put, ulid, seedOps, openBoard, until, settle, itemMap, idSet, serverMap, dragPath } from '../lib/harness.mjs'

const CAM = Object.freeze({ x: 0, y: 0, scale: 1 })
/** Label height of one line (SYMBOL_LABEL_FONT_SIZE 16 × LINE_HEIGHT 1.2) and the gap (SYMBOL_LABEL_GAP). */
const LH = 19.2
const GAP = 6

/** (Job 367) Width of the label "Betrag falsch" (shapes.js symbolLabelBox, estimated, one line). */
const LW_E = 97

/**
 * @param {string|undefined} side data.labelSide of E (36 × 36)
 * @param {number|undefined} shift data.labelShift
 * @return {{x: number, y: number, w: number, h: number}} (job 367) E's label in its own coordinates (shapes.js labelPlace)
 */
function eventLabel(side, shift) {
	const s = typeof shift === 'number' ? shift : 0
	switch (side) {
	case 'above': return { x: (36 - LW_E) / 2 + s, y: -GAP - LH, w: LW_E, h: LH }
	case 'right': return { x: 36 + GAP, y: (36 - LH) / 2 + s, w: LW_E, h: LH }
	case 'left': return { x: -GAP - LW_E, y: (36 - LH) / 2 + s, w: LW_E, h: LH }
	default: return { x: (36 - LW_E) / 2 + s, y: 36 + GAP, w: LW_E, h: LH }
	}
}

/** @return {{x: number, y: number}} a world point inside G's label on that side (G at 300, 200, 50 × 50) */
function labelPoint(side) {
	switch (side) {
	case 'above': return { x: 325, y: 200 - GAP - LH / 2 }
	case 'right': return { x: 350 + GAP + 12, y: 225 }
	case 'left': return { x: 300 - GAP - 12, y: 225 }
	default: return { x: 325, y: 250 + GAP + LH / 2 }
	}
}

export const E110 = {
	id: 'E110',
	title: 'Beschriftung weicht aus (Job 365): der „nein“-Ausgang unten schiebt die Beschriftung des Gateways nach oben oder zur Seite; Klick darauf trifft das Gateway; „Unten“ von Hand bleibt',
	async run(t, world) {
		const board = await world.board('E110 Beschriftung weicht aus')
		const [G, T] = [ulid(), ulid()]
		const res = await seedOps('alice', board, [
			put.shape(G, { x: 300, y: 200, w: 50, h: 50, data: { kind: 'bpmnExclusive', text: 'Genehmigt?' }, style: {} }),
			put.shape(T, { x: 265, y: 450, w: 120, h: 60 }),
		])
		t.must(res.every((x) => x === 'ok'), '[B] Vorbedingung: Gateway und Rechteck gesät', res)
		const a = await world.actor('alice-labelside', { user: 'alice' })
		const pa = a.page
		try {
			await pa.evaluate(([k, v]) => localStorage.setItem(k, v), [`knorke.cam.${board}`, JSON.stringify(CAM)])
			await openBoard(a, board)
			t.must(await until(async () => (await K.camera(pa))?.scale === 1, { timeout: 5000 }), '[D] Vorbedingung: das Board steht bei 100 %', await K.camera(pa))
			await K.waitIdle(pa, 10000)
			t.must((await itemMap(pa)).get(G)?.data?.labelSide === undefined, '[D] Vorbedingung: die Beschriftung steht unten')

			t.step('(1) Verbinder von G nach T')
			await pa.locator(CANVAS).first().focus()
			await pa.keyboard.press('l')
			const before = await idSet(pa)
			const g = await K.w2s(pa, 325, 225)
			const tt = await K.w2s(pa, 325, 480)
			await dragPath(pa, g, tt, { steps: 16 })
			const C = await until(async () => {
				for (const [k, it] of await itemMap(pa)) if (!before.has(k) && it.t === 'connector') return k
				return null
			}, { timeout: 5000 })
			t.must(C, '[S] (1) ein Verbinder entsteht')
			const c = (await itemMap(pa)).get(C)
			t.must(c?.data?.start?.item === G && c?.data?.end?.item === T, '[D] (1) Vorbedingung: von G nach T', c?.data)
			await pa.keyboard.press('v')
			const side = await until(async () => {
				const s = (await itemMap(pa)).get(G)?.data?.labelSide
				return s && s !== 'below' ? s : null
			}, { timeout: 5000 })
			t.check(['above', 'right', 'left'].includes(side), '[S] (1) die Beschriftung steht nicht mehr unten', side)
			await settle([pa])
			t.check(await until(async () => (await serverMap('alice', board)).get(G)?.data?.labelSide === side, { timeout: 5000 }), '[B] (1) der Server hat dieselbe Seite')

			t.step('(2) Klick auf die Beschriftung trifft G')
			await pa.keyboard.press('Escape')
			const lp = labelPoint(side)
			const ls = await K.w2s(pa, lp.x, lp.y)
			await pa.mouse.click(ls.x, ls.y)
			t.check(await until(async () => JSON.stringify(await K.selection(pa)) === JSON.stringify([G]), { timeout: 3000 }), '[S] (2) G ist gewählt', await K.selection(pa))

			t.step('(3) „Beschriftung: Unten“ von Hand')
			await pa.locator('.knorke-contextbar [data-knorke-section=color]').first().click({ timeout: 3000 })
			await pa.locator('[data-knorke-panel=color] [data-knorke-tab=text]').first().click({ timeout: 3000 })
			await pa.locator('[data-knorke-style="data.labelSide"][data-knorke-value="below"]').first().click({ timeout: 3000 })
			t.check(await until(async () => {
				const d = (await itemMap(pa)).get(G)?.data
				return d?.labelPin === 'on' && d?.labelSide === undefined
			}, { timeout: 3000 }), '[U] (3) gepinnt, unten', (await itemMap(pa)).get(G)?.data)
			t.check(await until(async () => (await pa.locator('[data-knorke-style="data.labelSide"][data-knorke-value="below"]').first().getAttribute('aria-pressed')) === 'true', { timeout: 3000 }), '[U] (3) „Unten“ ist gedrückt')

			t.step('(4) G rückt mit der Pfeiltaste: die Beschriftung bleibt unten')
			await pa.locator(CANVAS).first().focus()
			await pa.keyboard.press('ArrowRight')
			t.must(await until(async () => (await itemMap(pa)).get(G)?.x > 300, { timeout: 3000 }), '[D] (4) G ist verschoben', (await itemMap(pa)).get(G)?.x)
			await settle([pa])
			const d4 = (await serverMap('alice', board)).get(G)?.data
			t.check(d4?.labelPin === 'on' && d4?.labelSide === undefined, '[B] (4) weiter unten und gepinnt', d4)
		} finally {
			await world.drop(a)
		}
	},
}

export const E111 = {
	id: 'E111',
	title: 'Beschriftung rutscht (Job 367): das Randereignis unten an der Aufgabe mit Ausgang nach unten bekommt einen freien, verschobenen Platz; „Links“ von Hand rutscht unter die Aufgabe',
	async run(t, world) {
		const board = await world.board('E111 Beschriftung rutscht')
		const [H, E, T] = [ulid(), ulid(), ulid()]
		const res = await seedOps('alice', board, [
			put.shape(H, { x: 200, y: 200, w: 120, h: 80, data: { kind: 'bpmnTask', text: 'Rechnung prüfen' }, style: {} }),
			put.shape(E, { x: 260, y: 262, w: 36, h: 36, data: { kind: 'bpmnIntermediate', text: 'Betrag falsch' }, style: {} }),
			put.shape(T, { x: 248, y: 520, w: 60, h: 40 }),
		])
		t.must(res.every((x) => x === 'ok'), '[B] Vorbedingung: Aufgabe, Ereignis und Rechteck gesät', res)
		const a = await world.actor('alice-labelslide', { user: 'alice' })
		const pa = a.page
		try {
			await pa.evaluate(([k, v]) => localStorage.setItem(k, v), [`knorke.cam.${board}`, JSON.stringify(CAM)])
			await openBoard(a, board)
			t.must(await until(async () => (await K.camera(pa))?.scale === 1, { timeout: 5000 }), '[D] Vorbedingung: das Board steht bei 100 %', await K.camera(pa))
			await K.waitIdle(pa, 10000)

			t.step('(1) Verbinder von E nach T')
			await pa.locator(CANVAS).first().focus()
			await pa.keyboard.press('l')
			const before = await idSet(pa)
			await dragPath(pa, await K.w2s(pa, 278, 290), await K.w2s(pa, 278, 540), { steps: 16 })
			const C = await until(async () => {
				for (const [k, it] of await itemMap(pa)) if (!before.has(k) && it.t === 'connector') return k
				return null
			}, { timeout: 5000 })
			t.must(C, '[S] (1) ein Verbinder entsteht')
			const c = (await itemMap(pa)).get(C)
			t.must(c?.data?.start?.item === E && c?.data?.end?.item === T, '[D] (1) Vorbedingung: von E nach T', c?.data)
			await pa.keyboard.press('v')
			const shift = await until(async () => {
				const v = (await itemMap(pa)).get(E)?.data?.labelShift
				return typeof v === 'number' && v !== 0 ? v : null
			}, { timeout: 5000 })
			t.check(shift !== null, '[S] (1) die Beschriftung ist entlang ihrer Seite verschoben', (await itemMap(pa)).get(E)?.data)
			await settle([pa])
			t.check(await until(async () => (await serverMap('alice', board)).get(E)?.data?.labelShift === shift, { timeout: 5000 }), '[B] (1) der Server hat dieselbe Verschiebung')
			await pa.keyboard.press('Escape')
			const d1 = (await itemMap(pa)).get(E).data
			const l1 = eventLabel(d1.labelSide, d1.labelShift)
			const ls = await K.w2s(pa, 260 + l1.x + l1.w / 2, 262 + l1.y + l1.h / 2)
			await pa.mouse.click(ls.x, ls.y)
			t.check(await until(async () => JSON.stringify(await K.selection(pa)) === JSON.stringify([E]), { timeout: 3000 }), '[S] (1) Klick auf die Beschriftung wählt E', await K.selection(pa))

			t.step('(2) „Beschriftung: Links“ von Hand rutscht unter die Aufgabe')
			await pa.locator('.knorke-contextbar [data-knorke-section=color]').first().click({ timeout: 3000 })
			await pa.locator('[data-knorke-panel=color] [data-knorke-tab=text]').first().click({ timeout: 3000 })
			await pa.locator('[data-knorke-style="data.labelSide"][data-knorke-value="left"]').first().click({ timeout: 3000 })
			t.check(await until(async () => {
				const d = (await itemMap(pa)).get(E)?.data
				return d?.labelPin === 'on' && d?.labelSide === 'left' && d?.labelShift > 0
			}, { timeout: 3000 }), '[U] (2) links, gepinnt, nach unten verschoben', (await itemMap(pa)).get(E)?.data)
			await settle([pa])
			const d2 = (await serverMap('alice', board)).get(E)?.data
			t.check(d2?.labelSide === 'left' && d2?.labelShift > 0, '[B] (2) der Server hat links und die Verschiebung', d2)
			const l2 = eventLabel(d2?.labelSide, d2?.labelShift)
			t.check(262 + l2.y >= 280 && 260 + l2.x + l2.w <= 260, '[S] (2) die Beschriftung steht unter der Aufgabe, links vom Ereignis', l2)
		} finally {
			await world.drop(a)
		}
	},
}
