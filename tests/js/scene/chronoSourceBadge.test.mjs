/**
 * SPDX-FileCopyrightText: 2026 hotochan123
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
/*
 * Factory job 657: the source badge of an event ("Source: …", job 530) shows on hover, but never while a text
 * editor is open; it lay under the format bar of the editor of a picture card, or squeezed between the bars at
 * the top.
 * - AK1 an open editor of an event with a source, the pointer on its card: no badge
 * - AK2 the badge stands, the editor opens without a pointer move: the badge goes in the same frame
 * - AK3 another event with a source hovered while an editor is open: no badge
 * - AK4 the editor closes (click beside it, Esc) with the pointer still on the card: the badge is back as before
 */
import { test, afterEach, beforeEach, mock } from 'node:test'
import assert from 'node:assert/strict'
import { callsOf, rcalls, setupScene } from './sceneHarness.mjs'
import { dispatch } from './fakeDom.mjs'
import { MAUERFALL_SRC, germanHistory } from '../../../dev/e2e/fixtures/boards6b.mjs'
import { dateLanguage, setDateLanguage } from '../../../src/model/timeFormat.js'

let h = null
let lang
beforeEach(() => {
	lang = dateLanguage()
	setDateLanguage('en')
	mock.timers.enable({ apis: ['Date'], now: new Date('2026-12-07T12:00:00') })
})
afterEach(() => {
	h?.restore()
	h = null
	setDateLanguage(lang)
	mock.timers.reset()
})

const OTHER_SRC = 'Bundesregierung, Pressefoto 1949'

/**
 * The chronology "Deutsche Geschichte seit 1945" with the Mauerfall picture card (its source) and the
 * Grundgesetz given a source too; the camera puts the Mauerfall card's centre at (500, 400).
 *
 * @return {{wall: object, law: object, at: Function}} the two events and the container point of a world point
 */
function board() {
	const b = germanHistory()
	const law = b.items.find((i) => i.data?.text === 'Grundgesetz')
	law.data.src = OTHER_SRC
	h = setupScene(b.items)
	const wall = h.model.get(b.items.find((i) => i.data?.text === 'Mauerfall').id)
	const a = h.model.abs(wall.id)
	const cam = { x: a.x + a.w / 2 - 500, y: a.y + a.h / 2 - 400, scale: 1 }
	h.scene.setCamera(cam)
	h.frame()
	const at = (id) => {
		const r = h.model.abs(id)
		return [r.x + r.w / 2 - cam.x, r.y + r.h / 2 - cam.y]
	}
	return { wall, law: h.model.get(law.id), at }
}

const lastBadge = () => {
	const c = callsOf('setTimeBadge')
	return c.length > 0 ? c[c.length - 1][0] : undefined
}
const hover = (x, y) => {
	h.pointer('pointermove', x, y, { buttons: 0 })
	h.frame()
}

test('the source badge shows on hover without an editor (as before the job)', () => {
	const { wall, law, at } = board()
	hover(...at(wall.id))
	assert.equal(h.scene.stats().timeBadge, 'Source: ' + MAUERFALL_SRC.slice(0, 59) + '…', 'cut to 60 characters')
	assert.match(lastBadge()?.text ?? '', /^Source: Bundesarchiv/)
	hover(...at(law.id))
	assert.equal(h.scene.stats().timeBadge, 'Source: ' + OTHER_SRC)
})

test('AK1, AK2: the editor opens with the pointer still on the card: the badge goes at once and stays away', () => {
	const { wall, at } = board()
	const p = at(wall.id)
	hover(...p)
	assert.notEqual(h.scene.stats().timeBadge, null, 'the badge stands before')
	const n = rcalls.length
	assert.equal(h.scene.openTextEditor(wall.id), true)
	// AK2: no pointer move and no frame needed
	assert.ok(callsOf('setTimeBadge').length > 0 && rcalls.slice(n).some((c) => c[0] === 'setTimeBadge' && c[1] === null), 'setTimeBadge(null) when it opens')
	assert.equal(h.scene.stats().timeBadge, null)
	// AK1: the pointer moves on the card while the text is edited
	hover(p[0] + 3, p[1] + 2)
	hover(...p)
	assert.equal(h.scene.stats().timeBadge, null, 'none while editing')
	assert.equal(lastBadge(), null)
})

test('AK3: another event with a source hovered while an editor is open: no badge', () => {
	const { wall, law, at } = board()
	assert.equal(h.scene.openTextEditor(wall.id), true)
	hover(...at(law.id))
	assert.equal(h.scene.stats().timeBadge, null)
})

for (const [how, close] of [
	['a click beside it (blur)', () => dispatch(h.container.descendants().find((el) => el.tagName === 'TEXTAREA'), 'blur', {})],
	['Esc', () => h.key('Escape', { target: h.container.descendants().find((el) => el.tagName === 'TEXTAREA') })],
]) {
	test(`AK4: the editor closes by ${how} with the pointer still on the card: the badge is back without a move`, () => {
		const { wall, at } = board()
		hover(...at(wall.id))
		assert.equal(h.scene.openTextEditor(wall.id), true)
		assert.equal(h.scene.stats().timeBadge, null)
		close()
		h.frame()
		assert.equal(h.scene.stats().editing ?? null, null, 'the editor is closed')
		assert.match(h.scene.stats().timeBadge ?? '', /^Source: Bundesarchiv/)
		assert.match(lastBadge()?.text ?? '', /^Source: Bundesarchiv/)
	})
}
