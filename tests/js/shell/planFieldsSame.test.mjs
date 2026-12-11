/**
 * SPDX-FileCopyrightText: 2026 hotochan123
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
/**
 * Factory job 602 (one check for typed plan fields, model/planFields.js), AK1:
 * nothing visible changes. Written before the move, green on the code of
 * before and after it.
 *
 * The context bar (tlFieldEnter) and the table view (commit) of a project
 * plan take or refuse the same typed start, end and duration of a bar, mark
 * the field alike and give the same notice; the progress (context bar only)
 * keeps its own rule.
 */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { setupOf, useSfc } from './sfc.mjs'

useSfc()
const ContextBar = (await import('../../../src/components/ContextBar.vue')).default
const TimeView = (await import('../../../src/components/TimeView.vue')).default

const TYPED = Object.freeze(['0', '1', '10000', '', '101', '30.11.2026', '2026-13-01'])
const NOT_DATE = 'Not a date. Type e.g. Nov 30, 2026, 30.11.2026.'
const FROM_1 = 'Type a whole number from 1.'
const TO_100 = 'Type a whole number from 0 to 100.'
/** What each field takes of TYPED; every other value is refused with the field's notice. */
const TAKEN = Object.freeze({ start: ['30.11.2026'], end: ['30.11.2026'], duration: ['1', '101'], progress: ['0', '1', ''] })
const NOTICE = Object.freeze({ start: NOT_DATE, end: NOT_DATE, duration: FROM_1, progress: TO_100 })

/** @param {string} value the typed text @return {object} an input as far as the two handlers use one */
function input(value) {
	const attrs = new Map()
	return {
		value,
		attrs,
		focused: 0,
		setAttribute: (k, v) => attrs.set(k, String(v)),
		removeAttribute: (k) => attrs.delete(k),
		getAttribute: (k) => attrs.get(k) ?? null,
		focus() {
			this.focused += 1
		},
	}
}

/**
 * @param {string} f the field
 * @param {string} text what is typed into the context bar's field of a bar
 * @return {{taken: boolean, sent: string|null, invalid: string|null, notice: string|null}}
 */
function inBar(f, text) {
	const selection = {
		ids: ['b1'], count: 1, types: new Set(['shape']), fields: [], mixed: [], canConnect: false, box: null,
		tlBar: { id: 'b1', start: '2030-01-07', end: '2030-01-18', units: 2, unit: 'week', progress: 40 },
	}
	const { bindings, emitted } = setupOf(ContextBar, { selection })
	const el = input(text)
	bindings.tlFieldEnter(f, { target: el })
	const sent = emitted.filter((x) => x[0] === 'tl-field')
	assert.ok(sent.length <= 1)
	if (sent.length === 1) assert.equal(sent[0][1], f)
	return { taken: sent.length === 1, sent: sent[0]?.[2] ?? null, invalid: el.getAttribute('aria-invalid'), notice: el.getAttribute('title') }
}

/**
 * @param {string} f the field
 * @param {string} text what is typed into the table's cell of a bar
 * @param {boolean} [keep] Enter (the typed text stays when invalid)
 * @return {{taken: boolean, sent: string|null, invalid: string|null, notice: string|null, hint: string, value: string}}
 */
function inTable(f, text, keep = true) {
	const calls = []
	const { bindings } = setupOf(TimeView, {
		source: () => null, id: 'p1', view: 'table', rev: 0, top: null, rename: () => false,
		setField: (...a) => {
			calls.push(a)
			return true
		},
	})
	const e = { id: 'b1', kind: 'bar', name: 'Design', start: '2030-01-07', end: '2030-01-18', units: 2, locked: false }
	const el = input(text)
	const ok = bindings.commit(e, f, el, keep)
	assert.ok(calls.length <= 1)
	if (calls.length === 1) assert.deepEqual(calls[0].slice(0, 2), ['b1', f])
	assert.equal(ok, calls.length === 1, 'valid = sent (none of the typed values is the shown one)')
	return { taken: calls.length === 1, sent: calls[0]?.[2] ?? null, invalid: el.getAttribute('aria-invalid'), notice: el.getAttribute('title'), hint: bindings.hint.value, value: el.value }
}

for (const f of ['start', 'end', 'duration']) {
	test(`job 602 AK1: ${f} of a bar, context bar and table take or refuse the same values with the same notice`, () => {
		for (const text of TYPED) {
			const bar = inBar(f, text)
			const table = inTable(f, text)
			const want = TAKEN[f].includes(text)
			const m = `${f} "${text}"`
			assert.equal(bar.taken, want, m + ' context bar')
			assert.equal(table.taken, want, m + ' table')
			if (want) {
				assert.equal(bar.sent, text, m)
				assert.equal(table.sent, text, m)
				assert.equal(bar.invalid, 'false', m)
				assert.equal(table.invalid, null, m + ': the table never marked it')
				assert.equal(table.hint, '', m)
			} else {
				assert.equal(bar.invalid, 'true', m)
				assert.equal(table.invalid, 'true', m)
				assert.equal(bar.notice, NOTICE[f], m)
				assert.equal(table.notice, bar.notice, m + ': the same notice')
				assert.equal(table.hint, bar.notice, m + ': the table shows it (touch has no title)')
			}
		}
	})
}

test('job 602 AK1: typed text goes out trimmed; the table gives the shown value back on blur', () => {
	assert.equal(inBar('duration', ' 5 ').sent, '5')
	assert.equal(inTable('duration', ' 5 ').sent, '5')
	assert.equal(inBar('end', ' 30.11.2026 ').sent, '30.11.2026')
	assert.equal(inTable('end', ' 30.11.2026 ').sent, '30.11.2026')
	for (const text of ['05', '1e2', '١٢', '-1', '1.5']) {
		const bar = inBar('duration', text)
		const table = inTable('duration', text)
		assert.equal(bar.taken, text === '05', text)
		assert.equal(table.taken, bar.taken, text)
		assert.equal(table.notice, bar.notice, text)
	}
	assert.equal(inTable('duration', '0', true).value, '0', 'Enter keeps the typed text')
	assert.equal(inTable('duration', '0', false).value, '2', 'blur shows the stored value again')
	assert.equal(inTable('duration', '0', false).hint, FROM_1)
})

test('job 602 AK1: the progress of a bar (context bar only): 0–100 or empty', () => {
	for (const text of [...TYPED, '100', ' 7 ']) {
		const bar = inBar('progress', text)
		const want = TAKEN.progress.includes(text) || text === '100' || text === ' 7 '
		assert.equal(bar.taken, want, `progress "${text}"`)
		if (want) {
			assert.equal(bar.sent, text.trim())
			assert.equal(bar.invalid, 'false')
		} else {
			assert.equal(bar.invalid, 'true')
			assert.equal(bar.notice, TO_100, text)
		}
	}
})

test('job 602 AK1: the date of a milestone in the context bar reads a date like a bar\'s start', () => {
	const selection = { ids: ['m1'], count: 1, types: new Set(['shape']), fields: [], mixed: [], canConnect: false, box: null, tlMs: { id: 'm1', date: '2030-01-16', allRows: false, locked: false } }
	for (const text of TYPED) {
		const { bindings, emitted } = setupOf(ContextBar, { selection })
		const el = input(text)
		bindings.tlFieldEnter('date', { target: el })
		const sent = emitted.filter((x) => x[0] === 'tl-field')
		assert.equal(sent.length === 1, text === '30.11.2026', text)
		if (sent.length === 0) assert.equal(el.getAttribute('title'), NOT_DATE)
	}
})
