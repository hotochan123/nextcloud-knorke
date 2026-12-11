/**
 * SPDX-FileCopyrightText: 2026 hotochan123
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
/*
 * (Job 262, design round 4 R4) The "+" buttons of tables (table-col,
 * table-row), frames with lanes (lane-add, col-add) and mind maps (mm-*): a
 * STRUCT_PLUS_PX circle in the selection colour with a white ring and a
 * white plus; "+ Lane" (a timeline's row-add: "+ Row") is a pill of the same height with its word instead of
 * the plus. Sizes in screen px; the renderer draws them in the uiGroup
 * (world units), so drawStructPlus takes the world size of one screen px.
 * (Job 520) The "⋮" buttons of a spot (spot-row:<key>, spot-col:<key>,
 * spot-lane:<key>, spot-column:<key>, spot-node:<key>) are the same circle
 * with three white dots instead of the plus; a click opens that spot's menu.
 */
import { boldLineWidth } from '../../model/text.js'
import {
	FONT_FAMILY, HANDLE_STROKE_PX, STRUCT_PLUS_BAR_PX, STRUCT_PLUS_FONT_PX, STRUCT_PLUS_PAD_X, STRUCT_PLUS_PX,
} from '../../model/tokens.js'
import { t } from '../../util/l10n.js'

/** (Job 520) Radius of a dot of a "⋮" button and the distance between two dots, screen px. */
export const STRUCT_DOT_R = 2
export const STRUCT_DOT_GAP = 6
/** (Job 520) Room (screen px) a row, column or lane needs beyond a "⋮" button to get one; also its inset in a column head. */
export const SPOT_ROOM_PX = 4

/**
 * @param {unknown} name handle name
 * @return {boolean} a "+" button of a table, a frame with lanes or a mind map
 */
export function isStructPlus(name) {
	return typeof name === 'string' && (name.startsWith('table-') || isSpotHandle(name) || name.startsWith('mm-') || name === 'lane-add' || name === 'row-add' || name === 'col-add')
}

/** (Job 520) A "⋮" handle's name: spot-<kind>:<key>. */
const SPOT_RE = /^spot-(row|col|lane|column|node):([0-9a-z]{1,32})$/

/**
 * @param {unknown} name handle name
 * @return {boolean} (job 520) a "⋮" button of a spot
 */
export function isSpotHandle(name) {
	return typeof name === 'string' && SPOT_RE.test(name)
}

/**
 * @param {unknown} name handle name
 * @return {{kind: string, key: string}|null} (job 520) the spot of a "⋮" button, null for any other name
 */
export function spotOf(name) {
	const m = typeof name === 'string' ? SPOT_RE.exec(name) : null
	return m ? { kind: m[1], key: m[2] } : null
}

/**
 * @param {string} kind row, col, lane, column or node
 * @param {string} key the key of the row, column, lane or node
 * @return {string} (job 520) the name of its "⋮" button
 */
export function spotHandle(kind, key) {
	return 'spot-' + kind + ':' + key
}

/**
 * @param {string} name handle name
 * @return {string} the word of the button ('' for a round "+")
 */
export function structPlusLabel(name) {
	if (name === 'row-add') return t('knorke', '+ Row')
	return name === 'lane-add' ? t('knorke', '+ Lane') : ''
}

/**
 * The size of a "+" button in screen px: a STRUCT_PLUS_PX circle, the pill
 * of a labelled one as wide as its word (bold, estimated per glyph) plus
 * STRUCT_PLUS_PAD_X on both sides.
 *
 * @param {string} name handle name
 * @return {{w: number, h: number, label: string}}
 */
export function structPlusSize(name) {
	const label = structPlusLabel(name)
	const w = label === '' ? STRUCT_PLUS_PX : Math.max(STRUCT_PLUS_PX, Math.ceil(boldLineWidth(label, STRUCT_PLUS_FONT_PX)) + 2 * STRUCT_PLUS_PAD_X)
	return { w, h: STRUCT_PLUS_PX, label }
}

/**
 * Whether a point lies on a "+" button: a mouse within the circle (radius
 * STRUCT_PLUS_PX / 2) or, for a pill, within its rectangle plus 2 px.
 *
 * @param {string} name handle name
 * @param {number} dx screen px from the button's centre
 * @param {number} dy screen px from the button's centre
 * @return {boolean}
 */
export function onStructPlus(name, dx, dy) {
	const s = structPlusSize(name)
	if (s.label !== '') return Math.abs(dx) <= s.w / 2 + 2 && Math.abs(dy) <= s.h / 2 + 2
	return Math.hypot(dx, dy) <= s.w / 2
}

/**
 * Paints a "+" button into the box (0, 0, w, h) of a Konva shape: the pill or
 * circle filled with fill and ringed in ring (HANDLE_STROKE_PX), then the
 * white plus or the word; (job 520) with dots three white dots one above
 * the other (⋮) instead of the plus.
 *
 * @param {object} c Konva context
 * @param {{w: number, h: number, px: number, fill: string, ring: string, label: string, dots?: boolean}} b world
 *   box, world units per screen px, colours and word
 */
export function drawStructPlus(c, b) {
	const r = Math.min(b.w, b.h) / 2
	c.beginPath()
	c.moveTo(r, 0)
	c.lineTo(b.w - r, 0)
	c.arc(b.w - r, r, r, -Math.PI / 2, Math.PI / 2)
	c.lineTo(r, b.h)
	c.arc(r, r, r, Math.PI / 2, Math.PI * 1.5)
	c.closePath()
	c.setAttr('fillStyle', b.fill)
	c.fill()
	c.setAttr('strokeStyle', b.ring)
	c.setAttr('lineWidth', HANDLE_STROKE_PX * b.px)
	c.stroke()
	if (b.label !== '') {
		c.setAttr('fillStyle', b.ring)
		c.setAttr('font', `bold ${STRUCT_PLUS_FONT_PX * b.px}px ${FONT_FAMILY}`)
		c.setAttr('textAlign', 'center')
		c.setAttr('textBaseline', 'middle')
		c.fillText(b.label, b.w / 2, b.h / 2)
		return
	}
	if (b.dots === true) {
		// job 520: ⋮, dots of STRUCT_DOT_R screen px, STRUCT_DOT_GAP apart (centre to centre)
		c.setAttr('fillStyle', b.ring)
		for (const k of [-1, 0, 1]) {
			c.beginPath()
			c.arc(b.w / 2, b.h / 2 + k * STRUCT_DOT_GAP * b.px, STRUCT_DOT_R * b.px, 0, Math.PI * 2)
			c.fill()
		}
		return
	}
	const half = (STRUCT_PLUS_BAR_PX / 2) * b.px
	c.beginPath()
	c.moveTo(b.w / 2 - half, b.h / 2)
	c.lineTo(b.w / 2 + half, b.h / 2)
	c.moveTo(b.w / 2, b.h / 2 - half)
	c.lineTo(b.w / 2, b.h / 2 + half)
	c.setAttr('lineCap', 'round')
	c.stroke()
}
