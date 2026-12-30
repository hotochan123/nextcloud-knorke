/**
 * SPDX-FileCopyrightText: 2026 hotochan123
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

/**
 * Wall-clock limits of the JS unit tests that hold when the host is busy (factory job 641).
 *
 * Two factory slots run builds, E2E and the reference boards side by side; a fixed limit
 * then fails although the code is as fast as ever (job 639: 699 ms against 500 ms). A timed
 * part that misses its limit is checked against a reference workload measured right after
 * it: when the host is slower by a factor f (at most 3), the limit is f times the limit.
 * A slowdown of the code under test does not slow the reference, so it still fails. Each
 * test gets up to three tries, each with a fresh setup, so no cache of an earlier try counts.
 */

import assert from 'node:assert/strict'
import { readFileSync, writeFileSync, renameSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

/** Largest load factor a limit is stretched by. */
export const MAX_FACTOR = 3
/** How long a reference time stored by an earlier run counts. */
export const REF_MAX_AGE_MS = 7 * 24 * 3600 * 1000
/** Where runs on this host keep the quickest reference time. */
export const REF_FILE = join(tmpdir(), 'knorke-timelimit-ref.json')

/** Keeps the reference's result alive, so the JIT cannot drop the work. */
export const sink = { v: 0 }

/**
 * The fixed reference workload: arithmetic and allocation, a few ms on a quiet host.
 *
 * @return {number}
 */
export function referenceWork() {
	let acc = 0
	const arr = []
	for (let i = 0; i < 200000; i++) {
		acc = (acc * 31 + i) % 1000003
		if (i % 4 === 0) arr.push({ i, s: String(acc) })
	}
	for (const o of arr) acc += o.s.length
	sink.v = acc
	return acc
}

/**
 * Reads the quickest reference time stored on this host, or Infinity.
 *
 * @param {string} file
 * @param {number} nowMs
 * @return {number}
 */
export function readStoredRef(file, nowMs) {
	try {
		const j = JSON.parse(readFileSync(file, 'utf8'))
		if (typeof j?.ms === 'number' && j.ms > 0 && typeof j.at === 'number' && nowMs - j.at < REF_MAX_AGE_MS && j.at <= nowMs) return j.ms
	} catch {}
	return Infinity
}

/**
 * Stores a reference time when it beats the stored one (atomic: temp file and rename).
 *
 * @param {string} file
 * @param {number} ms
 * @param {number} nowMs
 */
export function storeRef(file, ms, nowMs) {
	if (!(ms > 0) || ms >= readStoredRef(file, nowMs)) return
	const tmp = `${file}.${process.pid}.${Math.random().toString(36).slice(2)}`
	try {
		writeFileSync(tmp, JSON.stringify({ ms, at: nowMs }))
		renameSync(tmp, file)
	} catch {}
}

/**
 * Builds the limit check; the tests of this module hand in a fake clock and reference.
 *
 * @param {object} [o]
 * @param {() => number} [o.now] clock in ms
 * @param {() => number} [o.reference] runs the reference workload, returns its time in ms
 * @param {{read:() => number, write:(ms:number) => void}} [o.store] the host's stored reference
 * @return {(limitMs:number, run:(state:any) => any, opts?:{setup?:() => any, label?:string, tries?:number}) => {ms:number, result:any, attempts:number, factor:number}}
 */
export function makeTimer(o = {}) {
	const now = o.now ?? (() => performance.now())
	const reference = o.reference ?? (() => {
		const t = now()
		referenceWork()
		return now() - t
	})
	const store = o.store ?? {
		read: () => readStoredRef(REF_FILE, Date.now()),
		write: (ms) => storeRef(REF_FILE, ms, Date.now()),
	}
	let base = null
	const baseMs = () => {
		if (base === null) {
			let best = Infinity
			for (let i = 0; i < 5; i++) best = Math.min(best, reference())
			store.write(best)
			base = Math.min(best, store.read())
		}
		return base
	}
	return function assertFast(limitMs, run, { setup, label = 'timed part', tries = 3 } = {}) {
		const seen = []
		for (let attempt = 1; attempt <= tries; attempt++) {
			const state = setup ? setup() : undefined
			const t0 = now()
			const result = run(state)
			const ms = now() - t0
			let factor = 1
			if (ms > limitMs) {
				const b = baseMs()
				const ref = Math.min(reference(), reference())
				if (ref < base) {
					base = ref
					store.write(ref)
				}
				factor = Math.min(MAX_FACTOR, Math.max(1, ref / b))
			}
			if (ms <= limitMs * factor) return { ms, result, attempts: attempt, factor }
			seen.push(`${ms.toFixed(1)} ms (×${factor.toFixed(1)})`)
		}
		assert.fail(`${label}: ${seen.join(', ')} > ${limitMs} ms`)
	}
}

/**
 * Asserts that `run` takes at most `limitMs`, stretched by the host's load (at most × 3),
 * in one of `tries` tries. `setup` prepares each try unmeasured and hands its result to `run`.
 * Returns the passing try: its time, `run`'s result, the try number and the load factor.
 */
export const assertFast = makeTimer()
