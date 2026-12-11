/**
 * SPDX-FileCopyrightText: 2026 hotochan123
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
/*
 * Factory job 555: the key event (big card) of the vertical view keeps its
 * pastel category colour in both themes. The card's own rule sets the theme's
 * background with !important, so an inline background lost against it: the
 * colours come as variables and a more specific rule of the big card uses them;
 * its text is white on the category "Black" (round 1).
 */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { CH_CAT_COLORS } from '../../../src/model/chrono.js'
import { NO_CAT } from '../../../src/model/chronoView.js'
import { bigCardInk } from '../../../src/model/timeViews.js'
import { PALETTE, contrastRatio } from '../../../src/model/tokens.js'

const vue = fs.readFileSync(new URL('../../../src/components/TimeView.vue', import.meta.url), 'utf8')

/** The declarations of the rule whose selector list is exactly sel. */
function block(sel) {
	const i = vue.indexOf('\n' + sel + ' {')
	assert.ok(i >= 0, sel)
	return vue.slice(i, vue.indexOf('}', i))
}

test('the big card binds its category tones as variables, no inline background or border', () => {
	const m = vue.match(/:style="r\.ev\.kind === 'big' \? (\{[^}]*\})/)
	assert.ok(m, 'style binding of the vertical card')
	assert.match(m[1], /'--knorke-ev-light': r\.ev\.light/)
	assert.match(m[1], /'--knorke-ev-strong': r\.ev\.strong/)
	assert.doesNotMatch(m[1], /\bbackground\b|borderColor/)
})

test('the rule of the big card beats the card\'s own !important background and border', () => {
	const base = block('.knorke-timeview__card')
	assert.match(base, /background: [^;]+ !important;/)
	assert.match(base, /border: [^;]+ !important;/)
	const big = block('.knorke-timeview__card.knorke-timeview__card--big')
	assert.match(big, /background: var\(--knorke-ev-light, #e0e0dd\) !important;/)
	assert.match(big, /border-color: var\(--knorke-ev-strong, #6f6f6d\) !important;/)
	// the base rule comes first, so the more specific rule wins either way; keep the order
	assert.ok(vue.indexOf('\n.knorke-timeview__card {') < vue.indexOf('\n.knorke-timeview__card.knorke-timeview__card--big {'))
})

test('the text of the big card takes the ink chosen for its tone, dark by default, the date included', () => {
	const i = vue.indexOf('\n.knorke-timeview__card.knorke-timeview__card--big,\n.knorke-timeview__card--big * {')
	assert.ok(i >= 0)
	assert.match(vue.slice(i, vue.indexOf('}', i)), /color: var\(--knorke-ev-ink, #191b1d\) !important;/)
	assert.match(vue, /'--knorke-ev-ink': bigCardInk\(r\.ev\.light\)/)
})

test('bigCardInk: dark text on every light category tone, white on "Black"; at least 4.5 : 1 for every category colour', () => {
	for (const key of CH_CAT_COLORS) {
		const { light } = PALETTE.find((p) => p.key === key)
		const ink = bigCardInk(light)
		assert.equal(ink, key === 'schwarz' ? '#ffffff' : '#191b1d', key)
		assert.ok(contrastRatio(ink, light) >= 4.5, `${key}: ${contrastRatio(ink, light)}`)
	}
	assert.equal(bigCardInk(NO_CAT.light), '#191b1d')
	assert.ok(contrastRatio('#191b1d', NO_CAT.light) >= 4.5)
})
