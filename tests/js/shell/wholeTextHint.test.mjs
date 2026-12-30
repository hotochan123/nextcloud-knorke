/**
 * SPDX-FileCopyrightText: 2026 hotochan123
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
/*
 * Factory job 636, read cut texts without editing: WholeTextHint.vue
 * rendered on the server (sfc.mjs):
 * - AK3 a tooltip from the mouse, a popover (role dialog) from a hold; the
 *   head line above the text; the Markdown of the board: bold as <strong>,
 *   italic as <em>, code as <code>, list items with their marker, every
 *   line of its own
 * - a text with HTML, a script and a javascript: link stays text: no tag,
 *   no href, no event attribute
 */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { useSfc } from './sfc.mjs'

useSfc()
const { createSSRApp } = await import('vue')
const { renderToString } = await import('vue/server-renderer')
const WholeTextHint = (await import('../../../src/components/WholeTextHint.vue')).default

const render = (props) => renderToString(createSSRApp(WholeTextHint, props)).then((h) => h.replace(/<!--[^>]*-->/g, ''))

test('AK3: a tooltip of a resting mouse, a popover of a hold; the head above the text', async () => {
	const tip = await render({ id: 'n1', head: '23. Mai 1618', text: 'Prager Fenstersturz', rect: null })
	assert.match(tip, /role="tooltip"/)
	assert.match(tip, /data-knorke-wholetext="n1"/)
	assert.ok(tip.indexOf('data-knorke-wholetext-head') < tip.indexOf('Prager Fenstersturz'))
	assert.match(tip, /23\. Mai 1618/)
	const held = await render({ id: 'n1', head: '', text: 'x', rect: null, hold: true })
	assert.match(held, /role="dialog"/)
	assert.doesNotMatch(held, /data-knorke-wholetext-head/, 'no head without one')
})

test('AK3: the Markdown of the board: bold, italic, code, list items, lines', async () => {
	const html = await render({ id: 'n1', text: '**Ziel:** *bald* `npm test`\n- erster Punkt\n1. zweiter\nletzte Zeile', rect: null })
	assert.match(html, /<strong[^>]*>Ziel:<\/strong>/)
	assert.match(html, /<em[^>]*>bald<\/em>/)
	assert.match(html, /<code[^>]*>npm test<\/code>/)
	assert.match(html, /knorke-wholetext__marker[^>]*>•<\/span>/)
	assert.match(html, /knorke-wholetext__marker[^>]*>1\.<\/span>/)
	assert.equal((html.match(/class="knorke-wholetext__line/g) ?? []).length, 4)
	assert.doesNotMatch(html, /\*\*/)
})

test('a text with HTML, a script and a javascript: link stays text', async () => {
	const html = await render({ id: 'n1', head: '<b>Kopf</b>', text: '<img src=x onerror=alert(1)> **<b>x</b>** [klick](javascript:alert(1)) <script>alert(2)</script>', rect: null })
	assert.doesNotMatch(html, /<img|<script|<b>|<a[ >]|href=/)
	assert.doesNotMatch(html.replace(/>[^<]*</g, "><"), /onerror/, "onerror only inside the text")
	assert.match(html, /&lt;img src=x onerror=alert\(1\)&gt;/)
	assert.match(html, /&lt;b&gt;Kopf&lt;\/b&gt;/)
})
