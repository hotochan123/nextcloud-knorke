/**
 * SPDX-FileCopyrightText: 2026 hotochan123
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
/*
 * Typing goes into the selected item (factory job 648).
 *
 * E130 on a board of alice's own, desktop 1440 × 900, light theme, real keys:
 *   (1) nothing selected: S switches to the shape tool with the notice
 *       [data-knorke-toast=tool] "… (S)" and the shape button lights up
 *       ([data-knorke-tool-flash]) and stops after about 1 s; V back;
 *   (2) N and a click put a note (Esc ends its editor), which stays selected; alice types
 *       "Gründung 1998" right away: the editor opens with the first letter,
 *       every letter lands (G, r, n, d … no grid, no tool), Esc: the note's
 *       text is "Gründung 1998", the tool is still select, the grid off;
 *   (3) the note selected again, she types "!": it goes at the end;
 *   (3b) (job 664) the note selected, she types " und Smartwatch": the first
 *       key, Space, opens the editor with the space (no pan, nothing lost);
 *       then Space held with a mouse drag moves the board, the text stays;
 *   (4) Esc twice (nothing selected), C: the cursors toast has "Undo"; a
 *       click on it shows the cursors again (localStorage knorke.cursors gone).
 * Screenshots of each step land in the run's output folder (E130-*.png).
 * Own board, no instance setting: before E09, directly after E129. Flake
 * gate: --only E130 --repeat 3.
 *
 * Check labels start with exactly ONE owner (SPEC-M1 §9.6): [S] scene,
 * [C] session and UI, [B] the server, [D] a harness precondition.
 */
import { K, DESKTOP, TABLET, openBoard, until, idSet, itemMap, sleep, settle } from '../lib/harness.mjs'

/** A screenshot into the run's output folder (KD_E2E_OUT), E130-<name>.png. */
async function shot(page, name) {
	const dir = process.env.KD_E2E_OUT
	if (dir) await page.screenshot({ path: `${dir}/E130-${name}.png` }).catch(() => {})
}

const editorOpen = async (page) => (await page.locator('textarea[data-knorke-editor]').count()) > 0
const toastText = async (page, hook) => page.evaluate((h) => document.querySelector(`[data-knorke-toast=${h}]`)?.textContent ?? null, hook)

export const E130 = {
	id: 'E130',
	title: 'Tippen schreibt ins gewählte Objekt (Job 648): Werkzeug per Buchstabe mit Hinweis und Aufleuchten, Notiz anlegen und sofort tippen, Zeichen ans Ende, C mit Rückgängig',
	async run(t, world) {
		const board = await world.board('E130 Tippen')
		const a = await world.actor('alice-typeinto', { user: 'alice', viewport: DESKTOP })
		const pa = a.page
		try {
			await openBoard(a, board)
			const canvas = await pa.locator('canvas').first().boundingBox()
			t.must(canvas, '[D] die Leinwand ist da')
			const mid = { x: canvas.x + canvas.width / 2, y: canvas.y + canvas.height / 2 }
			await pa.mouse.click(mid.x + 200, mid.y + 200)
			await settle([pa])

			t.step('(1) nichts gewählt: S wählt das Formwerkzeug, mit Hinweis und Aufleuchten')
			await pa.keyboard.press('s')
			t.check(await until(async () => (await K.scene(pa))?.tool === 'shape', { timeout: 3000 }), '[S] (1) S: Formwerkzeug')
			const tt = await until(() => toastText(pa, 'tool'), { timeout: 3000 })
			t.check(typeof tt === 'string' && tt.includes('(S)'), '[C] (1) der Hinweis nennt das Werkzeug und S', tt)
			t.check(await pa.locator('[data-knorke-tool=shape][data-knorke-tool-flash]').count() === 1, '[C] (1) der Knopf leuchtet auf')
			await shot(pa, '1-tool-notice')
			await sleep(1400)
			t.check(await pa.locator('[data-knorke-tool-flash]').count() === 0, '[C] (1) nach gut 1 s nicht mehr')
			await pa.keyboard.press('Escape')
			await pa.keyboard.press('v')
			t.must(await until(async () => (await K.scene(pa))?.tool === 'select', { timeout: 3000 }), '[S] (1) V: zurück zur Auswahl')

			t.step('(2) N, Klick: eine Notiz; sofort „Gründung 1998“ tippen')
			await pa.keyboard.press('n')
			const before = await idSet(pa)
			await pa.mouse.click(mid.x, mid.y)
			const N = await until(async () => {
				for (const [k, it] of await itemMap(pa)) if (!before.has(k) && it.t === 'sticky') return k
				return null
			}, { timeout: 4000 })
			t.must(N, '[S] (2) eine neue Notiz')
			// a new note may open its editor: Esc ends it, the note stays selected (the case of the user stand-in)
			if (await until(() => editorOpen(pa), { timeout: 800 })) await pa.keyboard.press('Escape')
			t.must(await until(async () => !(await editorOpen(pa)), { timeout: 3000 }), '[D] (2) kein Editor offen')
			t.must(await until(async () => JSON.stringify(await K.selection(pa)) === JSON.stringify([N]), { timeout: 3000 }), '[S] (2) sie ist gewählt', await K.selection(pa))
			const grid0 = (await K.scene(pa))?.grid
			await pa.keyboard.type('Gründung 1998')
			t.check(await until(() => editorOpen(pa), { timeout: 3000 }), '[S] (2) Tippen öffnet ihren Editor')
			t.check(await pa.evaluate(() => document.activeElement?.hasAttribute?.('data-knorke-editor') === true), '[S] (2) der Editor hat den Fokus')
			await shot(pa, '2-typing')
			await pa.keyboard.press('Escape')
			t.check(await until(async () => (await itemMap(pa)).get(N)?.data?.text === 'Gründung 1998', { timeout: 3000 }), '[C] (2) jeder Buchstabe steht in der Notiz', (await itemMap(pa)).get(N)?.data?.text)
			const sc = await K.scene(pa)
			t.check(sc?.tool === 'select', '[S] (2) kein Werkzeug gewechselt', sc?.tool)
			t.check(sc?.grid === grid0, '[S] (2) das Gitter unverändert (G)', sc?.grid)

			t.step('(3) die Notiz gewählt: „!“ kommt ans Ende')
			t.must(await until(async () => JSON.stringify(await K.selection(pa)) === JSON.stringify([N]), { timeout: 3000 }), '[S] (3) die Notiz bleibt gewählt', await K.selection(pa))
			await pa.keyboard.type('!')
			await pa.keyboard.press('Escape')
			t.check(await until(async () => (await itemMap(pa)).get(N)?.data?.text === 'Gründung 1998!', { timeout: 3000 }), '[C] (3) angehängt, nichts ersetzt', (await itemMap(pa)).get(N)?.data?.text)

			t.step('(3b) Job 664: „ und Smartwatch“ – das Leerzeichen zuerst geht nicht verloren; Leertaste halten + ziehen schwenkt')
			t.must(await until(async () => JSON.stringify(await K.selection(pa)) === JSON.stringify([N]), { timeout: 3000 }), '[S] (3b) die Notiz ist gewählt', await K.selection(pa))
			await pa.keyboard.type(' und Smartwatch')
			t.check(await until(() => editorOpen(pa), { timeout: 3000 }), '[S] (3b) die Leertaste öffnet ihren Editor')
			await shot(pa, '3b-space-typed')
			await pa.keyboard.press('Escape')
			const want = 'Gründung 1998! und Smartwatch'
			t.check(await until(async () => (await itemMap(pa)).get(N)?.data?.text === want, { timeout: 3000 }), '[C] (3b) das Leerzeichen steht vor „und“', (await itemMap(pa)).get(N)?.data?.text)
			t.must(await until(async () => JSON.stringify(await K.selection(pa)) === JSON.stringify([N]), { timeout: 3000 }), '[S] (3b) die Notiz bleibt gewählt', await K.selection(pa))
			const cam0 = await K.camera(pa)
			await pa.keyboard.down('Space')
			await sleep(150)
			await pa.mouse.move(mid.x + 300, mid.y + 150)
			await pa.mouse.down()
			await pa.mouse.move(mid.x + 220, mid.y + 100, { steps: 6 })
			await pa.mouse.up()
			await sleep(600)
			await pa.keyboard.up('Space')
			await settle([pa])
			const cam1 = await K.camera(pa)
			t.check(cam0 && cam1 && (cam0.x !== cam1.x || cam0.y !== cam1.y), '[S] (3b) Leertaste + Ziehen schwenkt', { cam0, cam1 })
			t.check(!(await editorOpen(pa)), '[S] (3b) dabei kein Editor')
			t.check((await itemMap(pa)).get(N)?.data?.text === want, '[C] (3b) der Text unverändert', (await itemMap(pa)).get(N)?.data?.text)

			t.step('(4) nichts gewählt: C mit Rückgängig')
			await pa.keyboard.press('Escape')
			await pa.keyboard.press('Escape')
			t.must(await until(async () => JSON.stringify(await K.selection(pa)) === '[]', { timeout: 3000 }), '[D] (4) nichts gewählt', await K.selection(pa))
			await pa.keyboard.press('c')
			const undo = pa.locator('[data-knorke-toast=cursors] .knorke-toast__action').first()
			t.check(await until(async () => (await undo.count()) > 0, { timeout: 3000 }), '[C] (4) der Hinweis hat „Rückgängig“')
			t.check(await pa.evaluate(() => localStorage.getItem('knorke.cursors')) === '0', '[C] (4) die Cursor sind aus')
			await shot(pa, '4-cursors-undo')
			await undo.click({ timeout: 3000 })
			t.check(await until(async () => (await pa.evaluate(() => localStorage.getItem('knorke.cursors'))) === null, { timeout: 3000 }), '[C] (4) Rückgängig: die Cursor sind wieder an')
		} finally {
			await world.drop(a)
		}
	},
}

/** The text of a mind map node (data.texts holds it in one bucket). */
const nodeTextOf = (it, key) => {
	for (const b of Object.values(it?.data?.texts ?? {})) if (b && typeof b[key] === 'string') return b[key]
	return null
}
/** The text of a table cell "<col>.<row>". */
const cellTextOf = (it, cell) => {
	const [c, r] = String(cell).split('.')
	return it?.data?.cells?.[c]?.[r] ?? ''
}

/** A screenshot into the run's output folder, E135-<name>.png. */
async function shot135(page, name) {
	const dir = process.env.KD_E2E_OUT
	if (dir) await page.screenshot({ path: `${dir}/E135-${name}.png` }).catch(() => {})
}

/**
 * Factory job 661. E135 on a board of alice's own, real keys:
 *   (1) desktop 1440 × 900, light: M and a click put a mind map, a click on its
 *       root focuses it, "Idee" typed goes at the end of its text;
 *       (job 664: then " neu", the space first, at its end);
 *   (2) B and a click put a table, a click on its middle cell selects that cell
 *       (scene stats cellFocus), "42" typed goes at the end of it
 *       (job 664: then " 2027", the space first, at its end); ArrowRight
 *       moves the selected cell, Esc drops it before the selection;
 *   (3) two notes selected: S switches to the shape tool with the notice
 *       [data-knorke-toast=tool] and the flash, the selection stays;
 *   (4) tablet 820 × 1180, dark, finger (CDP touch): a tap on the table's
 *       bottom-right cell selects it, "ok" lands in it; a tap on the mind map's
 *       root, "!" lands there.
 * Screenshots E135-*.png. Directly after E133, before E09. Flake gate:
 * --only E135 --repeat 3.
 */
export const E135 = {
	id: 'E135',
	title: 'Tippen in Mindmap-Knoten und Tabellenzellen, Werkzeugtaste bei anderer Auswahl (Job 661)',
	async run(t, world) {
		const board = await world.board('E135 Zellen')
		const a = await world.actor('alice-typecells', { user: 'alice', viewport: DESKTOP })
		const pa = a.page
		let M = null
		let T = null
		try {
			await openBoard(a, board)
			const canvas = await pa.locator('canvas').first().boundingBox()
			t.must(canvas, '[D] die Leinwand ist da')
			const mid = { x: canvas.x + canvas.width / 2, y: canvas.y + canvas.height / 2 }
			const created = async (type, before) => until(async () => {
				for (const [k, it] of await itemMap(pa)) if (!before.has(k) && it.t === type) return k
				return null
			}, { timeout: 4000 })
			const noEditor = async () => {
				if (await until(() => editorOpen(pa), { timeout: 800 })) await pa.keyboard.press('Escape')
				t.must(await until(async () => !(await editorOpen(pa)), { timeout: 3000 }), '[D] kein Editor offen')
			}

			t.step('(1) Mindmap: Wurzel anklicken, „Idee“ tippen')
			await pa.mouse.click(mid.x + 300, mid.y + 250)
			await pa.keyboard.press('Escape')
			await pa.keyboard.press('m')
			let before = await idSet(pa)
			await pa.mouse.click(mid.x - 300, mid.y - 150)
			M = await created('mindmap', before)
			t.must(M, '[S] (1) eine neue Mindmap')
			await noEditor()
			// the new map's root may hold the focus: a letter would go into it, so Esc twice (focus, selection)
			await pa.keyboard.press('Escape')
			await pa.keyboard.press('Escape')
			t.must(await until(async () => (await K.scene(pa))?.tool === 'select', { timeout: 3000 }), '[D] (1) Auswahlwerkzeug', (await K.scene(pa))?.tool)
			const mr = await K.rect(pa, M)
			await pa.mouse.click(mr.x + mr.w / 2, mr.y + mr.h / 2)
			const nf = await until(async () => (await K.scene(pa))?.nodeFocus ?? null, { timeout: 3000 })
			t.must(nf && nf.id === M, '[S] (1) der Knoten hat den Fokus', nf)
			const root0 = nodeTextOf((await itemMap(pa)).get(M), nf.key) ?? ''
			await pa.keyboard.type('Idee')
			t.check(await until(() => editorOpen(pa), { timeout: 3000 }), '[S] (1) Tippen öffnet den Editor des Knotens')
			await shot135(pa, '1-mindmap-typing')
			await pa.keyboard.press('Escape')
			t.check(await until(async () => nodeTextOf((await itemMap(pa)).get(M), nf.key) === root0 + 'Idee', { timeout: 3000 }), '[C] (1) „Idee“ steht am Ende des Knotens', nodeTextOf((await itemMap(pa)).get(M), nf.key))
			t.check((await K.scene(pa))?.tool === 'select', '[S] (1) kein Werkzeug gewechselt')
			// (job 664) the node keeps the focus: " neu", the space first, goes at its end
			await pa.keyboard.type(' neu')
			t.check(await until(() => editorOpen(pa), { timeout: 3000 }), '[S] (1) Job 664: die Leertaste öffnet den Editor des Knotens')
			await shot135(pa, '1b-mindmap-space')
			await pa.keyboard.press('Escape')
			t.check(await until(async () => nodeTextOf((await itemMap(pa)).get(M), nf.key) === root0 + 'Idee neu', { timeout: 3000 }), '[C] (1) Job 664: „ neu“ mit dem Leerzeichen', nodeTextOf((await itemMap(pa)).get(M), nf.key))

			t.step('(2) Tabelle: mittlere Zelle anklicken, „42“ tippen, Pfeil, Esc')
			await pa.keyboard.press('Escape')
			await pa.keyboard.press('Escape')
			await pa.keyboard.press('b')
			before = await idSet(pa)
			await pa.mouse.click(mid.x + 150, mid.y)
			T = await created('table', before)
			t.must(T, '[S] (2) eine neue Tabelle')
			await noEditor()
			await pa.keyboard.press('Escape')
			await pa.keyboard.press('Escape')
			t.must(await until(async () => (await K.scene(pa))?.tool === 'select', { timeout: 3000 }), '[D] (2) Auswahlwerkzeug', (await K.scene(pa))?.tool)
			const tr = await K.rect(pa, T)
			await pa.mouse.click(tr.x + tr.w / 2, tr.y + tr.h / 2)
			const cf = await until(async () => (await K.scene(pa))?.cellFocus ?? null, { timeout: 3000 })
			t.must(cf && cf.id === T, '[S] (2) eine Zelle ist gewählt', cf)
			await shot135(pa, '2-cell-selected')
			await pa.keyboard.type('42')
			t.check(await until(() => editorOpen(pa), { timeout: 3000 }), '[S] (2) Tippen öffnet die Zelle')
			await pa.keyboard.press('Escape')
			t.check(await until(async () => cellTextOf((await itemMap(pa)).get(T), cf.cell).endsWith('42'), { timeout: 3000 }), '[C] (2) „42“ steht in der Zelle', cellTextOf((await itemMap(pa)).get(T), cf.cell))
			t.check(JSON.stringify((await K.scene(pa))?.cellFocus) === JSON.stringify(cf), '[S] (2) nach Esc bleibt die Zelle gewählt', (await K.scene(pa))?.cellFocus)
			// (job 664) " 2027", the space first, goes at the end of the cell
			await pa.keyboard.type(' 2027')
			t.check(await until(() => editorOpen(pa), { timeout: 3000 }), '[S] (2) Job 664: die Leertaste öffnet die Zelle')
			await shot135(pa, '2b-cell-space')
			await pa.keyboard.press('Escape')
			t.check(await until(async () => cellTextOf((await itemMap(pa)).get(T), cf.cell).endsWith('42 2027'), { timeout: 3000 }), '[C] (2) Job 664: „ 2027“ mit dem Leerzeichen', cellTextOf((await itemMap(pa)).get(T), cf.cell))
			t.check(JSON.stringify((await K.scene(pa))?.cellFocus) === JSON.stringify(cf), '[S] (2) Job 664: die Zelle bleibt gewählt', (await K.scene(pa))?.cellFocus)
			await pa.keyboard.press('ArrowRight')
			const cf2 = (await K.scene(pa))?.cellFocus
			t.check(cf2 && cf2.cell !== cf.cell, '[S] (2) Pfeil rechts: die Nachbarzelle', cf2)
			t.check((await K.rect(pa, T))?.x === tr.x, '[S] (2) die Tabelle bleibt liegen')
			await pa.keyboard.press('Escape')
			t.check((await K.scene(pa))?.cellFocus === null && JSON.stringify(await K.selection(pa)) === JSON.stringify([T]), '[S] (2) Esc: erst die Zelle, die Tabelle bleibt gewählt')

			t.step('(3) zwei Notizen gewählt: S wechselt das Werkzeug mit Hinweis')
			await pa.keyboard.press('Escape')
			const notes = []
			for (const dx of [-260, 260]) {
				await pa.keyboard.press('n')
				before = await idSet(pa)
				await pa.mouse.click(mid.x + dx, mid.y + 260)
				const n = await created('sticky', before)
				t.must(n, '[S] (3) eine Notiz')
				notes.push(n)
				await noEditor()
				await pa.keyboard.press('Escape')
			}
			t.must(await until(async () => (await K.scene(pa))?.tool === 'select', { timeout: 3000 }), '[D] (3) Auswahlwerkzeug', (await K.scene(pa))?.tool)
			for (const [i, n] of notes.entries()) {
				const r = await K.rect(pa, n)
				if (i > 0) await pa.keyboard.down('Shift')
				await pa.mouse.click(r.x + r.w / 2, r.y + r.h / 2)
				if (i > 0) await pa.keyboard.up('Shift')
			}
			t.must(await until(async () => (await K.selection(pa))?.length === 2, { timeout: 3000 }), '[D] (3) zwei Notizen gewählt', await K.selection(pa))
			await pa.keyboard.press('s')
			t.check(await until(async () => (await K.scene(pa))?.tool === 'shape', { timeout: 3000 }), '[S] (3) S: Formwerkzeug')
			const tt = await until(async () => {
				const x = await toastText(pa, 'tool')
				return typeof x === 'string' && x.includes('(S)') ? x : null
			}, { timeout: 3000 })
			t.check(typeof tt === 'string' && tt.includes('Shape'), '[C] (3) der Hinweis nennt das Werkzeug', tt ?? await toastText(pa, 'tool'))
			t.check(await pa.locator('[data-knorke-tool=shape][data-knorke-tool-flash]').count() === 1, '[C] (3) der Knopf leuchtet auf')
			t.check((await K.selection(pa))?.length === 2, '[S] (3) die Auswahl bleibt')
			await shot135(pa, '3-tool-with-selection')
			t.check(!(await editorOpen(pa)), '[S] (3) kein Editor')
		} finally {
			await world.drop(a)
		}

		t.step('(4) Tablet, dunkel, Finger: Zelle und Knoten antippen und tippen')
		const b = await world.actor('alice-typecells-tablet', { user: 'alice', touch: true, viewport: TABLET, colorScheme: 'dark' })
		const pb = b.page
		try {
			await openBoard(b, board)
			await pb.keyboard.press('Shift+Digit1')
			await settle([pb])
			await sleep(600)
			const tr = await K.rect(pb, T)
			t.must(tr, '[D] (4) die Tabelle ist zu sehen')
			await pb.touchscreen.tap(tr.x + tr.w * 5 / 6, tr.y + tr.h * 5 / 6)
			const cf = await until(async () => (await K.scene(pb))?.cellFocus ?? null, { timeout: 3000 })
			t.must(cf && cf.id === T, '[S] (4) ein Fingertipp wählt die Zelle', cf)
			await shot135(pb, '4-tablet-cell')
			const c0 = cellTextOf((await itemMap(pb)).get(T), cf.cell)
			await pb.keyboard.type('ok')
			t.check(await until(() => editorOpen(pb), { timeout: 3000 }), '[S] (4) Tippen öffnet die Zelle')
			await shot135(pb, '4-tablet-cell-typing')
			await pb.keyboard.press('Escape')
			t.check(await until(async () => cellTextOf((await itemMap(pb)).get(T), cf.cell) === c0 + 'ok', { timeout: 3000 }), '[C] (4) „ok“ steht in der Zelle', cellTextOf((await itemMap(pb)).get(T), cf.cell))
			await pb.keyboard.press('Escape')
			await pb.keyboard.press('Escape')
			const mr = await K.rect(pb, M)
			await pb.touchscreen.tap(mr.x + mr.w / 2, mr.y + mr.h / 2)
			const nf = await until(async () => (await K.scene(pb))?.nodeFocus ?? null, { timeout: 3000 })
			t.must(nf && nf.id === M, '[S] (4) ein Fingertipp fokussiert den Knoten', nf)
			const n0 = nodeTextOf((await itemMap(pb)).get(M), nf.key) ?? ''
			await pb.keyboard.type('!')
			await shot135(pb, '4-tablet-node-typing')
			await pb.keyboard.press('Escape')
			t.check(await until(async () => nodeTextOf((await itemMap(pb)).get(M), nf.key) === n0 + '!', { timeout: 3000 }), '[C] (4) „!“ steht im Knoten', nodeTextOf((await itemMap(pb)).get(M), nf.key))
		} finally {
			await world.drop(b)
		}
	},
}
