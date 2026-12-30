/**
 * SPDX-FileCopyrightText: 2026 hotochan123
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
/*
 * Factory job 530, AK8 (src/board/chronoPicture.js): a picture file becomes
 * a copy in the board of at most IMAGE_MAX characters:
 * - PNG and JPEG only; over FILE_MAX bytes or PIXELS_MAX pixels: nothing
 * - a small file stays as it is; a large one is drawn again as a JPEG from a
 *   long side of 1024, × 0.7 per try, at most 6 tries
 * - its shape: height per width in thousandths, clamped
 * - "From Files": the file picker, then WebDAV with the request token, every
 *   path segment encoded; nothing picked or not read: null
 */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { FILE_MAX, LONG_START, PIXELS_MAX, SHRINK_STEP, TRIES, canPickFiles, davUrl, isPictureFile, pickFromFiles, ratioOf, readPicture } from '../../../src/board/chronoPicture.js'
import { IMAGE_MAX } from '../../../src/model/shapeImage.js'

const file = (type, size = 100) => ({ type, size })
const readAs = (uri) => async () => uri
const SMALL = 'data:image/png;base64,' + 'A'.repeat(400)
const BIG = 'data:image/jpeg;base64,' + 'A'.repeat(IMAGE_MAX + 10)

/** An opener of a w × h picture; encode answers a data URI of `size(w, h)` characters. */
function opener(w, h, size, calls = []) {
	return async () => ({ w, h, encode: (cw, ch) => { calls.push([cw, ch]); return 'data:image/jpeg;base64,' + 'A'.repeat(size(cw, ch)) } })
}

test('PNG and JPEG only; the limits of a file and of a picture', async () => {
	assert.equal(isPictureFile(file('image/png')), true)
	assert.equal(isPictureFile(file('IMAGE/JPEG')), true)
	for (const t of ['image/svg+xml', 'image/gif', 'image/webp', 'text/html', '']) assert.equal(isPictureFile(file(t)), false, t)
	assert.deepEqual(await readPicture(file('image/svg+xml'), opener(1, 1, () => 1), readAs(SMALL)), { error: 'type' })
	assert.deepEqual(await readPicture(file('image/png', FILE_MAX + 1), opener(1, 1, () => 1), readAs(SMALL)), { error: 'read' })
	assert.deepEqual(await readPicture(file('image/png', 0), opener(1, 1, () => 1), readAs(SMALL)), { error: 'read' })
	assert.deepEqual(await readPicture(file('image/png'), opener(5001, 5000, () => 1), readAs(SMALL)), { error: 'read' }, 'over 25 million pixels')
	assert.ok(5001 * 5000 > PIXELS_MAX)
	assert.deepEqual(await readPicture(file('image/png'), async () => null, readAs(SMALL)), { error: 'read' }, 'not a picture')
	assert.deepEqual(await readPicture(file('image/png'), opener(1, 1, () => 1), readAs('data:text/html;base64,AAAA')), { error: 'read' })
})

test('a small file stays as it is; its shape in thousandths, clamped', async () => {
	assert.deepEqual(await readPicture(file('image/png'), opener(400, 300, () => 1), readAs(SMALL)), { uri: SMALL, imgR: 750 })
	assert.equal(ratioOf(100, 1), 200)
	assert.equal(ratioOf(1, 100), 5000)
})

test('a large one: drawn again from a long side of 1024, × 0.7 per try, at most 6 tries', async () => {
	const calls = []
	// fits from a long side of 501 on
	const r = await readPicture(file('image/jpeg', 5e6), opener(4000, 3000, (w) => (w > 501 ? IMAGE_MAX + 1 : 1000), calls), readAs(BIG))
	assert.equal(LONG_START, 1024)
	assert.deepEqual(calls, [[1024, 768], [716, 537], [501, 376]])
	assert.equal(r.imgR, 750)
	assert.equal(r.uri.length, 'data:image/jpeg;base64,'.length + 1000)
	const none = []
	assert.deepEqual(await readPicture(file('image/jpeg', 5e6), opener(4000, 3000, () => IMAGE_MAX + 1, none), readAs(BIG)), { error: 'read' })
	assert.equal(none.length, TRIES)
	assert.equal(none.at(-1)[0], Math.floor(Math.floor(Math.floor(Math.floor(Math.floor(1024 * SHRINK_STEP) * SHRINK_STEP) * SHRINK_STEP) * SHRINK_STEP) * SHRINK_STEP))
	const small = []
	await readPicture(file('image/png', 5e6), opener(300, 600, () => IMAGE_MAX + 1, small), readAs(BIG))
	assert.deepEqual(small[0], [300, 600], 'never larger than it is')
})

test('"From Files": the picker of the page, WebDAV with the request token, every segment encoded', async () => {
	assert.equal(canPickFiles(undefined), false)
	assert.equal(canPickFiles({ dialogs: { filepicker() {} } }), true)
	assert.equal(davUrl('/Photos/a b/#1?.jpg', 'al ice', '/remote.php/dav/files/al%20ice/'), '/remote.php/dav/files/al%20ice/Photos/a%20b/%231%3F.jpg')
	assert.equal(davUrl('/../x/./y.png', 'u', '/dav/u'), '/dav/u/x/y.png')
	const seen = []
	const oc = { dialogs: { filepicker: (title, cb, multi, types) => { seen.push([title, multi, types]); cb('/Photos/a.png') } } }
	const fetch = async (url, o) => { seen.push([url, o.headers.requesttoken, o.credentials]); return { ok: true, blob: async () => new Blob(['x'], { type: 'image/png' }), headers: { get: () => 'image/png' } } }
	const b = await pickFromFiles('Choose', { oc, user: 'alice', token: 'tok', fetch, root: '/dav/files/alice' })
	assert.equal(b.type, 'image/png')
	assert.deepEqual(seen[0], ['Choose', false, ['image/png', 'image/jpeg']])
	assert.match(seen[1][0], /\/files\/alice\/Photos\/a\.png$/)
	assert.deepEqual(seen.slice(1).map((s) => s.slice(1)), [['tok', 'same-origin']])
	const nothing = { dialogs: { filepicker: (t, cb) => cb('') } }
	assert.equal(await pickFromFiles('C', { oc: nothing, user: 'alice', token: 't', fetch }), null)
	// job 774 F47: a picked file that does not load is an error, not a closed picker
	await assert.rejects(pickFromFiles('C', { oc, user: 'alice', token: 't', fetch: async () => ({ ok: false, status: 503 }), root: '/dav/files/alice' }), /503/)
	await assert.rejects(pickFromFiles('C', { oc, user: 'alice', token: 't', fetch: async () => { throw new TypeError('offline') }, root: '/dav/files/alice' }), /offline/)
	assert.equal(await pickFromFiles('C', { oc, user: '', token: 't', fetch }), null, 'a guest: no picker')
})
