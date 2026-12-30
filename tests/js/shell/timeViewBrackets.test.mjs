/**
 * SPDX-FileCopyrightText: 2026 hotochan123
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
/*
 * Factory job 629 (round 1): the brackets of the "Lanes" view mix the period's
 * colour with the theme's text colour, so their names (bold 13 px) have at
 * least 4.5 : 1 on the page in every theme; on the dark page the bare colours
 * had 3.5 : 1 and "Black" 1.04 : 1.
 */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { PALETTE, contrastRatio, frameStroke } from '../../../src/model/tokens.js'

const vue = fs.readFileSync(new URL('../../../src/components/TimeView.vue', import.meta.url), 'utf8')

/** color-mix(in srgb, a share %, b) of two #rrggbb. */
const mix = (a, b, share) => '#' + [1, 3, 5].map((i) => Math.round(parseInt(a.slice(i, i + 2), 16) * share + parseInt(b.slice(i, i + 2), 16) * (1 - share)).toString(16).padStart(2, '0')).join('')

test('a bracket\'s name is readable in every theme, for every colour of the palette', () => {
	const m = vue.match(/\.knorke-timeview__svgbracket \{\s*fill: color-mix\(in srgb, var\(--knorke-br, #6f6f6d\) (\d+)%, var\(--color-main-text, #191b1d\)\);/)
	assert.ok(m, 'the rule of the brackets')
	assert.match(vue, /class="knorke-timeview__svgbracket" :style="\{ '--knorke-br': b\.strong \}"/)
	// Nextcloud's page and text colours: light, dark, light and dark high contrast
	for (const [page, text] of [['#ffffff', '#222222'], ['#171717', '#ebebeb'], ['#ffffff', '#000000'], ['#000000', '#ffffff']]) {
		for (const p of PALETTE) {
			const c = mix(frameStroke(p.light), text, Number(m[1]) / 100)
			assert.ok(contrastRatio(c, page) >= 4.5, `${p.key} on ${page}: ${c} ${contrastRatio(c, page)}`)
		}
	}
})
