/**
 * SPDX-FileCopyrightText: 2026 hotochan123
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
/*
 * The boxes of the layout check of the reference boards (factory job 637, dev/e2e/scenarios/refboards.mjs, debug hook
 * __knorke.layoutBoxes), in the lazy part "vector" (util/parts.js): the nodes of items, built as an export builds them
 * (KonvaRenderer #exportNodes), are drawn into a VectorContext under a Konva SceneCanvas of size 0, as "Save as SVG"
 * does, and layoutRects turns its text and picture commands into boxes in world units. Nothing of the stage changes.
 */
import { VectorContext, apply } from './vectorContext.js'
import { isChrono, layoutOps } from '../model/chronoFrame.js'
import { localToday } from '../model/chrono.js'
import { exportIds } from './exportImage.js'

/**
 * @param {(ids: string[]) => Promise<void>} pictures waits until the pictures of the items are decoded
 * @param {(root: object, ids: string[]) => Array<{id: string, node: object}>} build adds the nodes of the items to root
 * @param {Function} measure the text metrics (VectorContext's measure)
 * @param {Function} resolveColor a CSS colour the browser normalises
 * @param {Function} Group Konva.Group (the renderer's, so this part imports no Konva)
 * @param {Function} SceneCanvas Konva's SceneCanvas
 * @param {object} model the scene's model
 * @return {Promise<{boxes: object[], lines: object[], failed: string[], stale: string[]}>} boxes (layoutRects) of the whole board
 *   (exportIds); lines (job 782): what the connectors stroke and fill, {owner, d, clip} in world units; failed: the ids whose node could not be drawn; stale: the children of its chronologies that a fresh
 *   layout (layoutOps) would move or size anew, so what is stored is not what the layout gives (e.g. a picture card
 *   stored with the size of a plain card)
 */
export async function layoutBoxes(pictures, build, measure, resolveColor, Group, SceneCanvas, model) {
	const ids = exportIds(model)
	await pictures(ids)
	const root = new Group({ listening: false })
	try {
		const ctx = new VectorContext({ measure, resolveColor })
		const canvas = new SceneCanvas({ width: 0, height: 0, pixelRatio: 1 })
		canvas.getContext()._context = ctx
		const failed = []
		for (const { id, node } of build(root, ids)) {
			if (id === 'overlay') continue
			ctx.beginGroup(id)
			try {
				node.drawScene(canvas)
			} catch (err) {
				failed.push(id)
			}
			ctx.endGroup()
		}
		const stale = []
		for (const id of ids) {
			if (!isChrono(model.get(id))) continue
			const lay = layoutOps(model, id, { today: localToday() })
			for (const op of lay.ops ?? []) if (op.id !== id) stale.push(op.id)
		}
		const lines = []
		let owner = null
		for (const op of ctx.ops) {
			if (op.op === 'group') owner = op.id
			else if (op.op === 'path' && model.get(owner)?.t === 'connector') lines.push({ owner, d: op.d, clip: op.clip })
		}
		return { boxes: layoutRects(ctx.ops), lines, failed, stale }
	} finally {
		root.destroy()
	}
}

/**
 * The boxes of what an export draws: one per text and picture command of ops, in device space
 * (the axis-aligned bounds of its corners under m), cut to the bounds of every clip path it was drawn under. A text
 * spans its measured width and, around its alphabetic baseline, 0.8 of its size up and 0.2 down (the glyphs, not the
 * line height). The owner is the item of the enclosing group (a group "label-<id>" belongs to id); commands outside
 * a group have none. Boxes with nothing left after the clip, and texts of blanks only, are left out.
 *
 * @param {object[]} ops the commands of a VectorContext
 * @return {Array<{owner: (string|null), kind: ('text'|'picture'), x: number, y: number, w: number, h: number, text?: string}>}
 */
export function layoutRects(ops) {
	const out = []
	let owner = null
	const bounds = (m, x0, y0, x1, y1) => {
		const pts = [apply(m, x0, y0), apply(m, x1, y0), apply(m, x0, y1), apply(m, x1, y1)]
		const xs = pts.map((p) => p[0])
		const ys = pts.map((p) => p[1])
		return { x0: Math.min(...xs), y0: Math.min(...ys), x1: Math.max(...xs), y1: Math.max(...ys) }
	}
	const clipOf = (clip, b) => {
		for (const c of clip ?? []) {
			const xs = []
			const ys = []
			for (const s of c.d) {
				for (let i = 1; i + 1 < s.length; i += 2) {
					xs.push(s[i])
					ys.push(s[i + 1])
				}
			}
			if (xs.length === 0) return null
			b = { x0: Math.max(b.x0, Math.min(...xs)), y0: Math.max(b.y0, Math.min(...ys)), x1: Math.min(b.x1, Math.max(...xs)), y1: Math.min(b.y1, Math.max(...ys)) }
		}
		return b.x1 - b.x0 > 0 && b.y1 - b.y0 > 0 ? b : null
	}
	for (const op of ops) {
		if (op.op === 'group') owner = op.id.startsWith('label-') ? op.id.slice(6) : op.id
		else if (op.op === 'end') owner = null
		else if (op.op === 'text' && op.fill && op.text.trim() !== '') {
			const b = clipOf(op.clip, bounds(op.m, op.x, op.y - 0.8 * op.size, op.x + op.width, op.y + 0.2 * op.size))
			if (b) out.push({ owner, kind: 'text', x: b.x0, y: b.y0, w: b.x1 - b.x0, h: b.y1 - b.y0, text: op.text })
		} else if (op.op === 'image' && op.alpha > 0) {
			const b = clipOf(op.clip, bounds(op.m, op.x, op.y, op.x + op.w, op.y + op.h))
			if (b) out.push({ owner, kind: 'picture', x: b.x0, y: b.y0, w: b.x1 - b.x0, h: b.y1 - b.y0 })
		}
	}
	return out
}
