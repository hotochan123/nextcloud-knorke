/**
 * SPDX-FileCopyrightText: 2026 hotochan123
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
/*
 * Factory job 521 (canvas settings visible, U1), the shell part:
 * - AK1: the zoom menu (ZoomControls, SSR) with the prop view has after
 *   "Frames" a separator, "Show grid" (checkbox, key G), "Show other
 *   people's cursors" (checkbox, key C) and "Mouse wheel: <stage>" (a level);
 *   "Keyboard shortcuts" stays last; without view the group is missing
 * - AK2: "Snap to grid" only while the grid is shown and the prop edit holds
 * - AK3: the level "Mouse wheel": back entry, then the three stages as
 *   radios with the stage now checked; a choice emits wheel with it
 * - AK6: the moderation menu has "Unlock all" while unlockAll > 0 and mod;
 *   its click emits unlock-all; TopBar and BoardView pass it on
 * - AK7: the right-click menu of the empty canvas keeps its groups
 */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { register, unregister } from '@nextcloud/l10n'
import { menuGroups } from '../../../src/components/contextbar.js'
import { setupOf, useSfc } from './sfc.mjs'

useSfc()
const { createSSRApp } = await import('vue')
const { renderToString } = await import('vue/server-renderer')
const ZoomControls = (await import('../../../src/components/ZoomControls.vue')).default
const ModerationMenu = (await import('../../../src/components/ModerationMenu.vue')).default

const ROOT = fileURLToPath(new URL('../../../', import.meta.url))
const DE = JSON.parse(readFileSync(join(ROOT, 'l10n', 'de.json'), 'utf8')).translations
const src = (p) => readFileSync(join(ROOT, p), 'utf8')
const render = async (C, props) => (await renderToString(createSSRApp(C, props))).replace(/<!--[^>]*-->/g, '')
const VIEW = Object.freeze({ grid: false, gridSnap: true, cursors: true, wheel: 'auto' })

/**
 * @param {string} html rendered HTML
 * @return {string[]} the stub names and data-knorke hooks of the menu's entries in order
 */
const entries = (html) => [...html.matchAll(/<div data-stub="(NcActionButton|NcActionSeparator)"([^>]*)>/g)].map((m) => {
	const hook = m[2].match(/data-knorke-(?:action|submenu|wheel)="([^"]+)"/)
	return m[1] === 'NcActionSeparator' ? '|' : hook ? hook[1] : m[2].includes('data-knorke-submenu-back') ? 'back' : '?'
}).filter((x) => !['zoom-out', 'zoom-in', 'zoom-fit'].includes(x))

/** @param {string} html @param {string} hook @return {string} the opening tag of that entry */
const tag = (html, hook) => html.match(new RegExp(`<div data-stub="NcActionButton"[^>]*data-knorke-(?:action|submenu|wheel)="${hook}"[^>]*>`))[0]

/** ZoomControls with its menu on a given level (the internal ref set after setup). */
const onLevel = (level) => ({
	...ZoomControls,
	setup(p, ctx) {
		const b = ZoomControls.setup(p, ctx)
		b.level.value = level
		return b
	},
})

test('job 521 AK1: the zoom menu gets the group Show grid, cursors, Mouse wheel after Frames; Keyboard shortcuts stays last; no group without view', async () => {
	const html = await render(ZoomControls, { view: VIEW, edit: true })
	assert.deepEqual(entries(html), ['zoom-100', 'zoom-selection', 'frames', '|', 'grid', 'cursors', 'wheel', '|', 'shortcuts'])
	assert.match(tag(html, 'grid'), /type="checkbox"/)
	assert.match(tag(html, 'grid'), /model-value="false"/)
	assert.match(tag(html, 'grid'), /description="G"/)
	assert.match(tag(html, 'cursors'), /model-value="true"/)
	assert.match(tag(html, 'cursors'), /description="C"/)
	assert.match(tag(html, 'wheel'), /is-menu/)
	assert.match(html, /data-knorke-action="grid"[^>]*>\s*Show grid/)
	assert.match(html, /data-knorke-action="cursors"[^>]*>\s*Show other people(&#39;|')s cursors/)
	assert.match(html, /data-knorke-submenu="wheel"[^>]*>\s*Mouse wheel: Automatic/)
	assert.deepEqual(entries(await render(ZoomControls, {})), ['zoom-100', 'zoom-selection', 'frames', '|', 'shortcuts'])
	assert.match(await render(ZoomControls, { view: { ...VIEW, wheel: 'pan' } }), /data-knorke-submenu="wheel"[^>]*>\s*Mouse wheel: Pan/)
	register('knorke', DE)
	try {
		const de = await render(ZoomControls, { view: VIEW, edit: true })
		assert.match(de, /data-knorke-action="grid"[^>]*>\s*Raster anzeigen/)
		assert.match(de, /data-knorke-submenu="wheel"[^>]*>\s*Mausrad: Automatisch/)
	} finally {
		unregister('knorke')
	}
})

test('job 521 AK2: Snap to grid only with the grid shown and in mode edit, checked as gridSnap says', async () => {
	const on = await render(ZoomControls, { view: { ...VIEW, grid: true }, edit: true })
	assert.deepEqual(entries(on).slice(4, 8), ['grid', 'grid-snap', 'cursors', 'wheel'])
	assert.match(tag(on, 'grid'), /model-value="true"/)
	assert.match(tag(on, 'grid-snap'), /type="checkbox"/)
	assert.match(tag(on, 'grid-snap'), /model-value="true"/)
	assert.match(tag(await render(ZoomControls, { view: { ...VIEW, grid: true, gridSnap: false }, edit: true }), 'grid-snap'), /model-value="false"/)
	assert.ok(!entries(await render(ZoomControls, { view: { ...VIEW, grid: true }, edit: false })).includes('grid-snap'), 'not in view or vote')
	assert.ok(!entries(await render(ZoomControls, { view: VIEW, edit: true })).includes('grid-snap'), 'not without the grid')
})

test('job 521 AK3: the level Mouse wheel has back, a separator and the three stages as radios, the stage now checked', async () => {
	const html = await render(onLevel('wheel'), { view: { ...VIEW, wheel: 'zoom' } })
	assert.deepEqual(entries(html), ['back', '|', 'auto', 'zoom', 'pan'])
	assert.match(html, /data-knorke-submenu-back[^>]*>[\s\S]*?Mouse wheel</)
	for (const [s, label] of [['auto', 'Automatic'], ['zoom', 'Zoom'], ['pan', 'Pan']]) {
		assert.match(tag(html, s), /type="radio"/)
		assert.match(tag(html, s), /model-value="zoom"/)
		assert.match(tag(html, s), new RegExp(`value="${s}"`))
		assert.match(html, new RegExp(`data-knorke-wheel="${s}"[^>]*>\\s*Mouse wheel: ${label}`))
	}
	const zc = src('src/components/ZoomControls.vue')
	assert.match(zc, /:data-knorke-wheel="s"\s+@click="\$emit\('wheel', s\)"/)
	assert.match(zc, /type="radio"\s+close-after-click/)
	assert.match(zc, /data-knorke-action="grid"\s+@click="\$emit\('grid'\)"/)
	assert.match(zc, /data-knorke-action="grid-snap"\s+@click="\$emit\('grid-snap'\)"/)
	assert.match(zc, /data-knorke-action="cursors"\s+@click="\$emit\('cursors'\)"/)
	assert.match(zc, /@open="\$emit\('open'\)"/)
	const { bindings, emitted } = setupOf(ZoomControls, { percent: 100, frames: [], hasSelection: false, apple: false, view: VIEW, edit: true })
	await bindings.openLevel('wheel')
	assert.equal(bindings.level.value, 'wheel')
	assert.deepEqual(emitted, [], 'opening the level emits nothing (frames only for its own level)')
})

test('job 521: the board reads the view settings when the zoom menu opens and after each switch; a wheel stage goes to setWheel', () => {
	const bv = src('src/views/BoardView.vue')
	assert.match(bv, /:view="zoomView"\s+:edit="uiMode === 'edit'"\s+@open="readView"/)
	assert.match(bv, /@grid="viewSwitch\(\(s\) => s\.toggleGrid\(\)\)"/)
	assert.match(bv, /@grid-snap="viewSwitch\(\(s\) => s\.toggleGridSnap\(\)\)"/)
	assert.match(bv, /@cursors="viewSwitch\(\(s\) => s\.toggleCursors\(\)\)"/)
	assert.match(bv, /@wheel="\(stage\) => act\(null, \(s\) => s\.setWheel\(stage\)\)"/)
	assert.match(bv, /function viewSwitch\(fn\) \{[\s\S]*?fn\(s\)\s+readView\(\)/)
	assert.match(bv, /function readView\(\) \{\s+zoomView\.value = session\.value\?\.viewSettings\?\.\(\) \?\? null/)
})

test('job 521 AK6: the moderation menu has Unlock all while unlockAll > 0 (mod), in the wide and the overflow menu; its click emits unlock-all', async () => {
	const props = { mod: true, canPresent: true }
	const with3 = await render(ModerationMenu, { ...props, unlockAll: 3 })
	assert.match(with3, /data-knorke-action="present"[\s\S]*?data-knorke-action="unlock-all"[^>]*>[\s\S]*?Unlock all/)
	assert.match(await render(ModerationMenu, { ...props, overflow: true, unlockAll: 1 }), /data-knorke-action="unlock-all"/)
	assert.doesNotMatch(await render(ModerationMenu, { ...props, unlockAll: 0 }), /unlock-all/)
	assert.doesNotMatch(await render(ModerationMenu, { mod: false, overflow: true, unlockAll: 3 }), /unlock-all/)
	register('knorke', DE)
	try {
		assert.match(await render(ModerationMenu, { ...props, unlockAll: 3 }), /data-knorke-action="unlock-all"[^>]*>[\s\S]*?Alles entsperren/)
	} finally {
		unregister('knorke')
	}
	assert.match(src('src/components/ModerationMenu.vue'), /data-knorke-action="unlock-all"\s+@click="\$emit\('unlock-all'\)"/)
	const top = src('src/components/TopBar.vue')
	assert.equal(top.match(/:unlock-all="unlockAll"/g).length, 2, 'both moderation menus get the count')
	assert.equal(top.match(/@unlock-all="\$emit\('unlock-all'\)"/g).length, 2)
	const bv = src('src/views/BoardView.vue')
	assert.match(bv, /:unlock-all="unlockCount"/)
	assert.match(bv, /@menu-open="readMenuState"\s+@unlock-all="act\(null, \(s\) => s\.unlockAll\(\)\)"/)
	assert.match(bv, /unlockCount\.value = session\.value\?\.unlockAllIds\?\.\(\)\.length \?\? 0/)
})

test('job 521 AK7: the right-click menu of the empty canvas keeps its groups', () => {
	assert.deepEqual(menuGroups(null, null, { wheel: 'auto', unlockFrame: 1, unlockAll: 2, grid: true, gridSnap: false }), [['wheel', 'unlock-frame', 'unlock-all'], ['grid', 'grid-snap']])
})
