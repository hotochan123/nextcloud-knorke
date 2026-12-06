/**
 * SPDX-FileCopyrightText: 2026 hotochan123
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
/*
 * Chronology on the board (factory job 509): the parts of model/chrono.js
 * that need the frame and its children, pure.
 *
 * - isChrono / checkChronoFrame: a frame with a valid data.ch and neither
 *   lanes, columns, groups nor data.tl (the server's Chrono::checkFrame)
 * - layoutOps: the patches that put every event and period of a chronology
 *   where its dates say (x from the date, y from its side or stack level),
 *   grow the line (even: to the right, logarithmic: to the left, the right
 *   edge fixed) up to CH_W_MAX, with a new data.ch, changed dates, a dragged
 *   item's origin, or one item to add; a logarithmic line gets the future
 *   area its items after the reference need (data.ch.fw, job 513)
 * - chronoAt: the chronology whose box holds a world point
 * - snapDrag / snapEdges: the live position of one dragged event or period
 *   and of a period's moved end
 * - chronoCsv: one CSV line per event and period
 */
import { isLocked } from './locks.js'
import { plainText } from './richText.js'
import { csvField } from './table.js'
import {
	CH_BAND_GAP, CH_BAND_H, CH_UNIT_W, checkChrono, checkDate, dateAt, isChShape, localToday, refX, stackLevels, xOf, yearValue,
} from './chrono.js'

/** The widest chronology (Lanes::MAX_W, the frame size). */
export const CH_W_MAX = 100000
/** A period's narrowest and widest band (the shape size). */
const BAND_W_MIN = 10
const BAND_W_MAX = 20000
/** Room left beyond the outermost event when the line grows. */
const GROW_PAD = 8

const isMap = (v) => v !== null && typeof v === 'object' && !Array.isArray(v)
const absent = (v) => v === undefined || v === null
const q2 = (v) => Math.round(v * 100) / 100

/**
 * @param {object} data a frame's data
 * @return {boolean} (the server's verdict) data.ch is absent, or valid without lanes, columns, groups and data.tl
 */
export function checkChronoFrame(data) {
	if (!isMap(data) || absent(data.ch)) return true
	return checkChrono(data.ch) && absent(data.lanes) && absent(data.cols) && absent(data.tl) && absent(data.lgroups) && absent(data.cgroups)
}

/**
 * @param {object|null|undefined} item WireItem
 * @return {boolean} a chronology
 */
export function isChrono(item) {
	return item?.t === 'frame' && isMap(item.data) && !absent(item.data.ch) && checkChronoFrame(item.data)
}

/**
 * @param {object} c a chronology's child (isChShape)
 * @param {Map<string, object>} dates changed dates by id
 * @return {{at?: string, from?: string, to?: string}} its dates (a change on top)
 */
function datesOf(c, dates) {
	const d = { ...(c.kind === 'chEvent' ? { at: c.at } : { from: c.from, to: c.to }), ...(dates.get(c.id) ?? {}) }
	if (c.kind === 'chPeriod' && checkDate(d.from) && checkDate(d.to) && yearValue(d.to) < yearValue(d.from)) {
		return { from: d.to, to: d.from }
	}
	return d
}

/**
 * Where everything of a chronology goes.
 *
 * @param {object} model SceneModel (get, childrenOf)
 * @param {string} id the chronology (isChrono)
 * @param {object} [o] options
 * @param {object|null} [o.ch] its new data.ch (checked), null: as it is
 * @param {Map<string, object>} [o.dates] changed dates by child id ({at} or {from, to}; an event also {side})
 * @param {Map<string, {x: number, y: number, parent: (string|null)}>} [o.origin] the stored placement of a dragged child (its inverse)
 * @param {object|null} [o.add] one new child {kind, at | from, to, side, w, h}: its box comes back as added
 * @param {Set<string>} [o.drop] children that count as gone (job 513: deleted in the same step)
 * @param {string} [o.today] the local date of today
 * @return {{ops: object[], inverse: object[], added: ({x, y, w, h}|null), w: number}|{error: 'locked'}}
 *   'locked': a locked child would have to move
 */
export function layoutOps(model, id, { ch = null, dates = new Map(), origin = new Map(), add = null, drop = new Set(), today = localToday() } = {}) {
	const it = model.get(id)
	const cur = it.data.ch
	// the line without its future area (job 513); the layout gives it the area it needs
	const next = { ...(ch ?? cur) }
	delete next.fw
	const W0 = it.w
	const fw0 = refX(cur, W0) < W0 ? cur.fw : 0
	const lineY = it.h / 2
	const kids = []
	const others = []
	for (const cid of model.childrenOf(id) ?? []) {
		const c = model.get(cid)
		if (!c || c.parent !== id || drop.has(cid)) continue
		if (isChShape(c)) {
			kids.push({ id: cid, item: c, kind: c.data.kind, at: c.data.at, from: c.data.from, to: c.data.to, side: c.data.side, w: c.w, h: c.h })
		} else others.push(cid)
	}
	if (add) kids.push({ id: null, item: null, kind: add.kind, at: add.at, from: add.from, to: add.to, side: add.side, w: add.w, h: add.h })
	// a changed side of an event's card (dates: {side})
	const list = kids.map((k) => ({ ...k, side: (k.id !== null && dates.get(k.id)?.side) || k.side, d: datesOf(k, dates) }))
		.filter((k) => (k.kind === 'chEvent' ? checkDate(k.d.at) : checkDate(k.d.from) && checkDate(k.d.to)))
	const spans = (W) => list.map((k) => k.kind === 'chEvent'
		? { l: xOf(next, k.d.at, W, today) - k.w / 2, r: xOf(next, k.d.at, W, today) + k.w / 2, p: xOf(next, k.d.at, W, today) }
		: { l: xOf(next, k.d.from, W, today), r: xOf(next, k.d.to, W, today) })
	let W = W0
	let shift = 0
	if (next.scale === 'log') {
		// the past part P (the reference at its right end), grown to the left
		const P0 = W0 - fw0
		const sp = spans(P0)
		const min = Math.min(0, ...sp.map((s) => s.p ?? s.l))
		let P = P0
		if (min < 0) {
			P = Math.min(CH_W_MAX, Math.ceil(P0 - min + GROW_PAD))
			shift = P - P0
		}
		// the future area: up to the card of the farthest event after the reference, a period's end
		const need = Math.max(0, ...sp.map((s) => (s.p !== undefined ? (s.p > P0 ? s.r : 0) : (s.r > P0 ? s.r : 0)))) - P0
		// whole units (data.ch.fw is an integer), also when a width drawn by hand cuts it at CH_W_MAX
		const fw = need > 0 ? Math.min(Math.floor(CH_W_MAX - P), Math.ceil(need + GROW_PAD)) : 0
		if (fw >= 1) next.fw = fw
		W = P + (fw >= 1 ? fw : 0)
	} else {
		const max = Math.max(0, ...spans(W0).map((s) => s.p ?? s.r))
		if (max > W0) W = Math.max(W0, Math.min(CH_W_MAX, Math.ceil((max + GROW_PAD) / CH_UNIT_W) * CH_UNIT_W))
	}
	const clamp = (v) => Math.max(0, Math.min(W, Number.isFinite(v) ? v : 0))
	const levels = stackLevels(list.filter((k) => k.kind === 'chPeriod').map((k, i) => ({ id: k.id ?? '￿' + i, from: k.d.from, to: k.d.to })))
	const ops = []
	const inverse = []
	let added = null
	let pi = 0
	for (const k of list) {
		let box
		if (k.kind === 'chEvent') {
			const x = clamp(xOf(next, k.d.at, W, today))
			box = { x: q2(x - k.w / 2), y: q2(k.side === 'below' ? lineY : lineY - k.h), w: k.w }
		} else {
			const l = clamp(xOf(next, k.d.from, W, today))
			const r = clamp(xOf(next, k.d.to, W, today))
			const lv = levels.get(k.id ?? '￿' + pi) ?? 0
			pi++
			box = { x: q2(l), y: q2(lineY - CH_BAND_H / 2 + lv * (CH_BAND_H + CH_BAND_GAP)), w: q2(Math.min(BAND_W_MAX, Math.max(BAND_W_MIN, r - l))) }
		}
		if (k.id === null) {
			added = { x: box.x, y: box.y, w: box.w, h: k.h }
			continue
		}
		const c = k.item
		const o = origin.get(k.id)
		const changed = dates.get(k.id) ?? {}
		const p = {}
		const inv = {}
		const ox = o ? o.x : c.x
		const oy = o ? o.y : c.y
		const op = o ? o.parent : c.parent
		if (o || box.x !== c.x || box.y !== c.y || c.parent !== id) {
			Object.assign(p, { x: box.x, y: box.y, parent: id })
			Object.assign(inv, { x: ox, y: oy, parent: op ?? null })
		}
		if (k.kind === 'chPeriod' && box.w !== c.w) {
			p.w = box.w
			inv.w = c.w
		}
		if (k.kind === 'chEvent' && k.side !== c.data.side) {
			p['data.side'] = k.side
			inv['data.side'] = c.data.side ?? null
		}
		for (const f of ['at', 'from', 'to']) {
			if (k.d[f] !== undefined && k.d[f] !== c.data[f] && (f in changed || k.kind === 'chPeriod')) {
				p['data.' + f] = k.d[f]
				inv['data.' + f] = c.data[f] ?? null
			}
		}
		if (Object.keys(p).length === 0) continue
		if (isLocked(c)) return { error: 'locked' }
		ops.push({ o: 'patch', id: k.id, p })
		inverse.push({ o: 'patch', id: k.id, p: inv })
	}
	if (shift > 0) {
		for (const cid of others) {
			const c = model.get(cid)
			if (isLocked(c)) return { error: 'locked' }
			if (!Number.isFinite(c.x)) continue
			ops.push({ o: 'patch', id: cid, p: { x: q2(c.x + shift), y: c.y, parent: id } })
			inverse.push({ o: 'patch', id: cid, p: { x: c.x, y: c.y, parent: id } })
		}
	}
	const fp = {}
	const fi = {}
	if (ch !== null || next.fw !== cur.fw) {
		fp['data.ch'] = { ...next }
		fi['data.ch'] = { ...cur }
	}
	if (W !== W0) {
		fp.w = W
		fi.w = W0
		if (shift > 0) {
			Object.assign(fp, { x: q2(it.x - shift), y: it.y, parent: it.parent ?? null })
			Object.assign(fi, { x: it.x, y: it.y, parent: it.parent ?? null })
		}
	}
	if (Object.keys(fp).length > 0) {
		ops.unshift({ o: 'patch', id, p: fp })
		inverse.unshift({ o: 'patch', id, p: fi })
	}
	return { ops, inverse, added, w: W }
}

/**
 * @param {object} model SceneModel (topContainerAt, get, abs)
 * @param {number} wx world x
 * @param {number} wy world y
 * @param {Iterable<string>} [exclude] containers to skip
 * @return {string|null} the topmost container at the point when it is a chronology
 */
export function chronoAt(model, wx, wy, exclude = new Set()) {
	const id = model.topContainerAt(wx, wy, exclude)
	const it = id !== null ? model.get(id) : null
	if (!isChrono(it)) return null
	const a = model.abs(id)
	return a && !a.r ? id : null
}

/**
 * @param {object} model SceneModel
 * @param {object} item a child of a chronology (isChShape)
 * @return {{id: string, a: {x: number, y: number, w: number, h: number}, ch: object}|null} its chronology
 */
function parentChrono(model, item) {
	const pid = item?.parent ?? null
	const p = pid !== null && model.has?.(pid) ? model.get(pid) : null
	if (!isChShape(item) || !isChrono(p)) return null
	const a = model.abs(pid)
	return a ? { id: pid, a, ch: p.data.ch } : null
}

/**
 * The live position of one dragged event or period of a chronology: its
 * date rounded at the dragged x (dateAt), x where that date lies, y as
 * stored (its side or level).
 *
 * @param {object} model SceneModel
 * @param {object} item the dragged item
 * @param {{x: number, y: number, w: number, h: number}} box its box after the raw move (world)
 * @param {string} [today] the local date of today
 * @return {{x: number, y: number, at?: string, from?: string, to?: string}|null} world x, y and the new dates; null: no such item
 */
export function snapDrag(model, item, box, today = localToday()) {
	const pc = parentChrono(model, item)
	if (pc === null) return null
	const { a, ch } = pc
	const y = a.y + item.y
	if (item.data.kind === 'chEvent') {
		const at = dateAt(ch, box.x + box.w / 2 - a.x, a.w, today)
		return { x: a.x + xOf(ch, at, a.w, today) - box.w / 2, y, at }
	}
	if (!checkDate(item.data.from) || !checkDate(item.data.to)) return null
	const from = dateAt(ch, box.x - a.x, a.w, today)
	// even: the period keeps its length in units; logarithmic its width at the new place
	const to = ch.scale === 'log'
		? dateAt(ch, box.x + box.w - a.x, a.w, today)
		: dateAt(ch, xOf(ch, from, a.w, today) + (xOf(ch, item.data.to, a.w, today) - xOf(ch, item.data.from, a.w, today)), a.w, today)
	return { x: a.x + xOf(ch, from, a.w, today), y, from, to }
}

/**
 * The live edges of a period whose end is dragged by a handle.
 *
 * @param {object} model SceneModel
 * @param {object} item the period
 * @param {{x: number, w: number}} box its resized box (world)
 * @param {{left: boolean, right: boolean}} moving the edges the handle moves
 * @param {string} [today] the local date of today
 * @return {{x: number, w: number, from: string, to: string}|null} world x, w and its dates; null: no period of a chronology
 */
export function snapEdges(model, item, box, moving, today = localToday()) {
	const pc = parentChrono(model, item)
	if (pc === null || item.data.kind !== 'chPeriod' || !checkDate(item.data.from) || !checkDate(item.data.to)) return null
	const { a, ch } = pc
	let from = moving.left ? dateAt(ch, box.x - a.x, a.w, today) : item.data.from
	let to = moving.right ? dateAt(ch, box.x + box.w - a.x, a.w, today) : item.data.to
	if (yearValue(to) < yearValue(from)) {
		if (moving.left) from = to
		else to = from
	}
	const l = xOf(ch, from, a.w, today)
	const r = xOf(ch, to, a.w, today)
	return { x: a.x + l, w: Math.min(BAND_W_MAX, Math.max(BAND_W_MIN, r - l)), from, to }
}

/**
 * @param {object} model SceneModel (get, childrenOf)
 * @param {string} id a chronology
 * @param {string} [sep] separator (table.js csvSeparator)
 * @param {{kind: string, text: string, start: string, end: string, event: string, period: string}} [head] the names (translated)
 * @return {string|null} UTF-8 with BOM, CRLF after every line; null for no chronology
 */
export function chronoCsv(model, id, sep = ',', head = { kind: 'Kind', text: 'Text', start: 'Start date', end: 'End date', event: 'Event', period: 'Period' }) {
	const it = model?.has?.(id) ? model.get(id) : null
	if (!isChrono(it)) return null
	const rows = []
	for (const cid of model.childrenOf(id) ?? []) {
		const c = model.get(cid)
		if (!isChShape(c) || c.parent !== id) continue
		const ev = c.data.kind === 'chEvent'
		const start = ev ? c.data.at : c.data.from
		if (!checkDate(start) || (!ev && !checkDate(c.data.to))) continue
		const text = plainText(typeof c.data.text === 'string' ? c.data.text : '')
		rows.push({ y: yearValue(start), top: c.y, line: [ev ? head.event : head.period, text, start, ev ? '' : c.data.to] })
	}
	rows.sort((p, q) => p.y - q.y || p.top - q.top)
	const lines = [[head.kind, head.text, head.start, head.end], ...rows.map((r) => r.line)]
	return '﻿' + lines.map((l) => l.map((f) => csvField(f, sep)).join(sep) + '\r\n').join('')
}

/**
 * The handles of one selected item that a chronology leaves: on a
 * chronology the corners of the end that grows (even: right, logarithmic:
 * left; its height stays, TransformController), on its event none, on its
 * period the corners (no rotation).
 *
 * @param {object} model SceneModel
 * @param {object|null|undefined} item the one selected item
 * @param {string} name handle name (tl, tr, br, bl, rot)
 * @return {boolean} the handle stays
 */
export function chronoHandle(model, item, name) {
	if (isChrono(item)) return item.data.ch.scale === 'log' ? name === 'tl' || name === 'bl' : name === 'tr' || name === 'br'
	if (!isChShape(item) || !isChrono(model.has?.(item.parent ?? '') ? model.get(item.parent) : null)) return true
	return item.data.kind === 'chPeriod' && name !== 'rot'
}
