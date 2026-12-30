/**
 * SPDX-FileCopyrightText: 2026 hotochan123
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
/*
 * Factory job 641: wall-clock limits that hold under load (tests/js/timeLimit.mjs), AK1–AK5
 * and the risks of the spec, with a fake clock and a fake reference.
 */
import { test, describe } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, writeFileSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { makeTimer, referenceWork, readStoredRef, storeRef, REF_MAX_AGE_MS, MAX_FACTOR } from './timeLimit.mjs'

describe('job 641: wall-clock limits under load', () => {
	test('AK1: 700 ms against 500 ms passes when the reference is twice as slow', () => {
		// base learned on the first slow try: reference 10 ms then, 20 ms after the try
		let t = 0
		let calls = 0
		const timer = makeTimer({
			now: () => t,
			reference: () => (++calls <= 5 ? 10 : 20),
			store: { read: () => Infinity, write: () => {} },
		})
		const r = timer(500, () => { t += 700; return 42 })
		assert.equal(r.factor, 2)
		assert.equal(r.attempts, 1)
		assert.equal(r.result, 42)
	})

	test('AK2: a real slowdown with a quiet reference fails and names every try', () => {
		let t = 0
		const timer = makeTimer({ now: () => t, reference: () => 10, store: { read: () => Infinity, write: () => {} } })
		assert.throws(() => timer(500, () => { t += 700 }, { label: 'diagramCheck' }), (e) => {
			assert.equal(e.name, 'AssertionError')
			assert.match(e.message, /^diagramCheck: 700\.0 ms \(×1\.0\), 700\.0 ms \(×1\.0\), 700\.0 ms \(×1\.0\) > 500 ms$/)
			return true
		})
	})

	test('AK3: the load factor stops at 3', () => {
		for (const [ms, ok] of [[1600, false], [1400, true]]) {
			let t = 0
			let calls = 0
			const timer = makeTimer({ now: () => t, reference: () => (++calls <= 5 ? 10 : 100), store: { read: () => Infinity, write: () => {} } })
			const run = () => timer(500, () => { t += ms }, { tries: 1 })
			if (ok) assert.equal(run().factor, MAX_FACTOR)
			else assert.throws(run, /×3\.0/)
		}
	})

	test('AK4: an outlier is tried again, each try with a fresh setup', () => {
		let t = 0
		const times = [900, 300]
		let setups = 0
		const states = []
		const timer = makeTimer({ now: () => t, reference: () => 10, store: { read: () => Infinity, write: () => {} } })
		const r = timer(500, (s) => { states.push(s); t += times.shift() }, { setup: () => ({ n: ++setups }) })
		assert.equal(r.attempts, 2)
		assert.equal(setups, 2)
		assert.deepEqual(states, [{ n: 1 }, { n: 2 }])
	})

	test('AK5: a try under the limit runs no reference work', () => {
		let t = 0
		let refs = 0
		const timer = makeTimer({ now: () => t, reference: () => { refs++; return 10 }, store: { read: () => Infinity, write: () => {} } })
		const r = timer(500, () => { t += 499; return 'x' })
		assert.deepEqual([r.attempts, r.factor, r.result, refs], [1, 1, 'x', 0])
	})

	test('a quicker time stored by an earlier quiet run sets the base', () => {
		// this process starts under load (reference 30 ms), a quiet run stored 10 ms
		let t = 0
		const timer = makeTimer({ now: () => t, reference: () => 30, store: { read: () => 10, write: () => {} } })
		assert.equal(timer(500, () => { t += 1400 }).factor, 3)
		const t2 = makeTimer({ now: () => t, reference: () => 30, store: { read: () => Infinity, write: () => {} } })
		assert.throws(() => t2(500, () => { t += 700 }), 'without it the process is as strict as before')
	})

	test('risk: the real reference work is not optimised away', () => {
		referenceWork()
		let best = Infinity
		for (let i = 0; i < 3; i++) {
			const t0 = performance.now()
			referenceWork()
			best = Math.min(best, performance.now() - t0)
		}
		assert.ok(best > 0.5, `${best.toFixed(2)} ms`)
	})

	test('risk: the stored reference: only quicker, only fresh, broken files do not count', () => {
		const dir = mkdtempSync(join(tmpdir(), 'kd-tl-'))
		try {
			const f = join(dir, 'ref.json')
			const now = 1e12
			assert.equal(readStoredRef(f, now), Infinity, 'missing')
			storeRef(f, 8, now)
			assert.equal(readStoredRef(f, now), 8)
			storeRef(f, 12, now)
			assert.equal(readStoredRef(f, now), 8, 'a slower time does not replace it')
			storeRef(f, 5, now)
			assert.equal(readStoredRef(f, now), 5)
			assert.equal(readStoredRef(f, now + REF_MAX_AGE_MS), Infinity, 'too old')
			assert.equal(readStoredRef(f, now - 1000), Infinity, 'from the future')
			writeFileSync(f, '{"ms":')
			assert.equal(readStoredRef(f, now), Infinity, 'broken JSON')
			storeRef(f, 9, now)
			assert.deepEqual(JSON.parse(readFileSync(f, 'utf8')), { ms: 9, at: now })
			writeFileSync(f, JSON.stringify({ ms: 0, at: now }))
			assert.equal(readStoredRef(f, now), Infinity, 'zero')
		} finally {
			rmSync(dir, { recursive: true, force: true })
		}
	})
})
