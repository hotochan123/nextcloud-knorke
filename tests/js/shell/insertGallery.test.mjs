/**
 * SPDX-FileCopyrightText: 2026 hotochan123
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
/*
 * Factory job 532 (design round 6 step 5, I3), the shell:
 * - AK1: insertGallery.js – six diagrams in their order with name and
 *   sentence (German too), previews in palette colours only, the keyboard
 *   move between the tiles;
 * - AK2: the toolbar's "Insert" after "More tools" emits insert (no tool);
 *   InsertGallery.vue renders six named tiles, the focus starts at prop start,
 *   a pick is emitted once;
 * - AK4 (shell part): StartCard.vue shows the plan's and the chronology's
 *   fields with their first values in the language's form, hands what is
 *   typed to prop apply and marks a field it refuses; "Skip" and Esc.
 * - AK7: "Project plan" in German is "Projektplan"; no "Zeitplan" in l10n.
 */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { register, unregister } from '@nextcloud/l10n'
import { GALLERY_KEYS, PREVIEW_H, PREVIEW_W, galleryItems, galleryMove, previewOf } from '../../../src/components/insertGallery.js'
import { PALETTE } from '../../../src/model/tokens.js'
import { setupOf, useSfc } from './sfc.mjs'

useSfc()
const { createSSRApp } = await import('vue')
const { renderToString } = await import('vue/server-renderer')
const InsertGallery = (await import('../../../src/components/InsertGallery.vue')).default
const StartCard = (await import('../../../src/components/StartCard.vue')).default

const ROOT = fileURLToPath(new URL('../../../', import.meta.url))
const DE = JSON.parse(readFileSync(join(ROOT, 'l10n', 'de.json'), 'utf8')).translations
const render = async (C, props) => (await renderToString(createSSRApp(C, props))).replace(/<!--[^>]*-->/g, '')

async function inGerman(fn) {
	register('knorke', DE)
	try {
		return await fn()
	} finally {
		unregister('knorke')
	}
}

test('job 532 AK1: six diagrams – table, mind map, swimlanes, project plan, chronology, org chart – each with a name and one sentence', async () => {
	assert.deepEqual([...GALLERY_KEYS], ['table', 'mindmap', 'lanes', 'plan', 'chrono', 'org'])
	assert.deepEqual(galleryItems().map((g) => [g.key, g.name, g.desc]), [
		['table', 'Table', 'Rows and columns'],
		['mindmap', 'Mind map', 'Ideas around a centre'],
		['lanes', 'Swimlanes', 'Processes by responsibility'],
		['plan', 'Project plan', 'Bars on weeks and months'],
		['chrono', 'Chronology', 'Events on real dates'],
		['org', 'Org chart', 'Who belongs to whom'],
	])
	const de = await inGerman(() => galleryItems().map((g) => [g.name, g.desc]))
	assert.deepEqual(de, [
		['Tabelle', 'Zeilen und Spalten'],
		['Mindmap', 'Ideen um ein Zentrum'],
		['Swimlanes', 'Abläufe nach Zuständigkeit'],
		['Projektplan', 'Balken auf Wochen und Monaten'],
		['Zeitstrahl', 'Ereignisse auf echten Daten'],
		['Organigramm', 'Wer gehört zu wem'],
	])
})

test('job 532 AK1: every preview fits PREVIEW_W × PREVIEW_H and paints in palette colours only', () => {
	const allowed = new Set(PALETTE.flatMap((e) => [e.light, e.strong]).map((c) => c.toLowerCase()))
	for (const k of GALLERY_KEYS) {
		const els = previewOf(k)
		assert.ok(els.length > 3, k)
		for (const e of els) {
			for (const a of ['fill', 'stroke']) {
				const c = e.a[a]
				if (c === undefined || c === 'none') continue
				assert.ok(allowed.has(String(c).toLowerCase()), `${k}: ${a} ${c} is no palette colour`)
			}
			if (e.tag === 'rect') {
				assert.ok(e.a.x >= 0 && e.a.y >= 0 && e.a.x + e.a.width <= PREVIEW_W + 0.01 && e.a.y + e.a.height <= PREVIEW_H + 0.01, `${k}: rect inside`)
			}
		}
	}
})

test('job 532 AK1: arrows move between the tiles (three or two columns), Home and End; the edges hold', () => {
	assert.equal(galleryMove(0, 'ArrowRight', 3), 1)
	assert.equal(galleryMove(0, 'ArrowLeft', 3), 0)
	assert.equal(galleryMove(1, 'ArrowDown', 3), 4)
	assert.equal(galleryMove(4, 'ArrowUp', 3), 1)
	assert.equal(galleryMove(4, 'ArrowDown', 3), 4)
	assert.equal(galleryMove(3, 'ArrowDown', 2), 5)
	assert.equal(galleryMove(3, 'Home', 3), 0)
	assert.equal(galleryMove(0, 'End', 3), 5)
	assert.equal(galleryMove(2, 'Enter', 3), 2)
})

test('job 532 AK2: the toolbar\'s "Insert" stands after the tool groups, emits insert with the event and chooses no tool', () => {
	const src = readFileSync(join(ROOT, 'src/components/Toolbar.vue'), 'utf8')
	const loop = src.indexOf('v-for="(group, gi) in TOOL_GROUPS"')
	const ins = src.indexOf('data-knorke-tool="insert"')
	assert.ok(loop > 0 && ins > loop, 'after the groups')
	const block = src.slice(src.lastIndexOf('<NcButton', ins), src.indexOf('</NcButton>', ins))
	assert.match(block, /@click="\(e\) => \{ closePop\(\); emit\('insert', e\) \}"/)
	assert.doesNotMatch(block, /emit\('tool'/)
	assert.match(block, /:title="withShortcut\(t\('knorke', 'Insert'\), 'insert', apple\)"/)
})

test('job 532 AK2: the gallery renders six named tiles with their previews; the focus starts at start ("plan" for Z); a pick is emitted once', async () => {
	const html = await render(InsertGallery, { start: 'plan' })
	assert.match(html, /data-knorke-insert-gallery/)
	const tiles = [...html.matchAll(/data-knorke-insert="([a-z]+)"/g)].map((m) => m[1])
	assert.deepEqual(tiles, [...GALLERY_KEYS])
	assert.equal((html.match(/<svg/g) ?? []).length, 6)
	assert.match(html, /aria-label="Project plan: Bars on weeks and months"/)
	const tab0 = [...html.matchAll(/data-knorke-insert="([a-z]+)"[^>]*tabindex="0"|tabindex="0"[^>]*data-knorke-insert="([a-z]+)"/g)].map((m) => m[1] ?? m[2])
	assert.deepEqual(tab0, ['plan'], 'one roving tab stop, at the project plan')
	const { bindings, emitted } = setupOf(InsertGallery, { start: 'table' })
	assert.equal(bindings.focused.value, 0)
	bindings.pick('chrono')
	bindings.pick('table')
	assert.deepEqual(emitted, [['pick', 'chrono']])
})

test('job 532 AK4: the plan\'s start card – Starting in the language\'s form, Unit, Length with the unit; Finish hands the values to apply; a refused field is marked', async () => {
	const card = { id: 'x', kind: 'plan', values: { start: '2026-11-30', unit: 'week', length: 12 } }
	const seen = []
	const apply = (v) => {
		seen.push(v)
		return v.length === 3 ? { error: 'length' } : { ok: true }
	}
	const html = await render(StartCard, { card, at: { box: { x: 100, y: 100, w: 1000, h: 300 } }, view: { w: 1280, h: 800 }, top: 60, apply })
	assert.match(html, /data-knorke-start-card/)
	assert.match(html, /Set up project plan/)
	assert.deepEqual([...html.matchAll(/data-knorke-start-field="([a-z]+)"/g)].map((m) => m[1]), ['start', 'unit', 'length'])
	assert.match(html, /value="Nov 30, 2026"|value="30 Nov 2026"/)
	assert.match(html, /left:340px;top:148px;width:520px/)
	assert.match(html, /knorke-startcard__unit" aria-hidden="true">weeks</, 'the unit in the form of the number')
	const de = await inGerman(() => render(StartCard, { card, at: null, view: { w: 390, h: 844 }, top: 60, apply }))
	assert.match(de, /Projektplan einrichten/)
	assert.match(de, />Überspringen</)
	assert.match(de, />Fertig</)
	assert.match(de, /aria-hidden="true">Wochen</)
	assert.match(de, /width:374px/, 'a 390 px phone: the view\'s width − 16')
	const { bindings } = setupOf(StartCard, { card, at: null, view: { w: 1280, h: 800 }, top: 0, apply })
	bindings.length.value = 3
	assert.deepEqual(await bindings.done(), { error: 'length' })
	assert.equal(bindings.bad.value, 'length')
	bindings.length.value = 20
	assert.deepEqual(await bindings.done(), { ok: true })
	assert.equal(bindings.bad.value, null)
	assert.deepEqual(seen.at(-1), { start: 'Nov 30, 2026', unit: 'week', length: 20 })
})

test('job 532 AK4: the chronology\'s start card – From, To, Unit (day, week, month, year); a From before Christ allows only year', async () => {
	const card = { id: 'c', kind: 'chrono', values: { from: '2016', to: '2028', unit: 'year' } }
	const html = await render(StartCard, { card, at: null, view: { w: 1280, h: 800 }, top: 0, apply: () => ({ ok: true }) })
	assert.match(html, /Set up chronology/)
	assert.deepEqual([...html.matchAll(/data-knorke-start-field="([a-z]+)"/g)].map((m) => m[1]), ['from', 'to', 'unit'])
	assert.deepEqual([...html.matchAll(/<option value="([a-z]+)"/g)].map((m) => m[1]), ['day', 'week', 'month', 'year'])
	const seen = []
	const { bindings } = setupOf(StartCard, { card, at: null, view: { w: 1280, h: 800 }, top: 0, apply: (v) => { seen.push(v); return { ok: true } } })
	bindings.from.value = '44 BC'
	bindings.to.value = '14'
	assert.equal(bindings.bc.value, true)
	await bindings.done()
	assert.equal(seen[0].from, '44 BC')
})

test('job 532 AK7: "Project plan" is "Projektplan" in German, and no German text says "Zeitplan"', () => {
	assert.equal(DE['Project plan'], 'Projektplan')
	const all = JSON.stringify(DE)
	assert.equal(all.includes('Zeitplan'), false)
	assert.equal(DE.Timeline, undefined)
})
