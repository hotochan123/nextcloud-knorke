/**
 * SPDX-FileCopyrightText: 2026 hotochan123
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
/*
 * Runtime scene model (SPEC-M0 §6.2): the items the scene shows, their
 * absolute boxes, the parent/child index, the stacking order and an rbush
 * index for viewport queries (culling) and the engine-independent hit test.
 * Port of the core of the engine spike's model.js, extended:
 *
 * - generic parent: the absolute box is resolved through the parent chain (at
 *   most 8 levels, cycles count as root), independent of the load order. The
 *   child index Map<parentId, Set<childId>> also holds children of parents
 *   that are not (yet) known; such an item, or one whose parent is no
 *   container, lies at the root (offset 0) until the parent arrives, then it
 *   is recomputed and reindexed.
 * - cascade: when a container moves (patch or moveLocal), all descendants get
 *   new absolute boxes and rbush entries and land in ChangeSummary.geometry.
 * - no orderIndex map (O(n) per insert): order is compareOrder (rank, z, id)
 *   and the hit test sorts its few candidates with it.
 * - rbush padding from the registry (`pad`, SPEC-M1 §6.2, finding F4):
 *   'shadow' notes, 'title' frames (title band), 'stroke' shapes (half the
 *   stroke width), 'none' text and placeholders, (job 188) 'band' note pads
 *   (their sheets, model/pad.js; job 263 plus the note shadow); rotated boxes via
 *   rotatedBBox. (Job 211) A symbol, BPMN event or gateway with a label
 *   joins the label box (shapeLabelOf) to its entry, and a point on the
 *   label hits it.
 * - no stored font size, no version/rev/deleted (the server owns those).
 *
 * M1 v2 (SPEC-M1 §6.2, round 1a): hit mode 'shape' (SHAPES[kind].hit:
 * box, ellipse formula with tolerance, polygon; the inside always hits, also
 * with fillOpacity 0, unless hitTest's option hollow asks for the border band
 * of a shape without fill, job 170, and its text zone, job 177),
 * setBoxesLocal() for the transformer's live preview.
 *
 * Connector index (SPEC-M1 §6.2, round 1b):
 * - #links: Map<itemId, Set<connectorId>> from data.start.item/data.end.item,
 *   kept in load/apply, also for targets that are not known yet (like #kids);
 *   #conn: Map<connectorId, {geom: ConnGeom, label: LabelBox|null}>
 * - routing (connectors.routeConnector) over the ABSOLUTE boxes of the
 *   targets, or the preview box of setBoxResolver (remote drag preview); a
 *   missing target falls back to the last docked point of that end (the
 *   loose end stays where it was until the server's release arrives); a
 *   connector whose target was never known has no geometry: no rbush entry,
 *   no node, never dropped (it routes as soon as the target arrives)
 * - every change of a target's absolute box (apply, moveLocal, setBoxesLocal,
 *   frame cascade) re-routes its connectors; ChangeSummary.geometry and the
 *   returned sets report connectors whose route changed (also when it
 *   appears or vanishes)
 * - rbush entry of a connector: the route box padded with cap size +
 *   strokeWidth/2 ('line'), joined with the label box; hit mode 'line':
 *   distance to hitPts ≤ tol + strokeWidth/2, a cap, or the label box;
 *   queryRect and boundsOf take the route box; abs() stays the stored
 *   0 × 0 box (rule 12)
 * - (job 197) elbow connectors run around the other items (obstacles: every
 *   item but connectors, frames and the connector's own targets, by its
 *   rbush entry; connectors.elbowPlan); #watch holds each one's `watch`
 *   rectangle, and every change of an item's entry (move, resize, stroke,
 *   new, removed, frame cascade) re-routes the elbow connectors whose watch
 *   it touches before or after, so a route never depends on the history:
 *   it equals the route of a model loaded fresh with the same items
 * - (job 591) a dependency of a project plan (planView.js) that leaves a
 *   bar with its text beside it routes around that text (connectors.js
 *   `beside`); #beside holds the box each route was made with, and every
 *   change in a plan routes anew the dependencies whose box differs now
 *   (a bar renamed, a neighbour in its row moved), so the route still
 *   equals that of a model loaded fresh; (job 619) it keeps out of every
 *   label of its plan too (planView.js `labels`, `besideEnd`), and #beside
 *   holds the labels within the route's `reach` as well: a label outside
 *   it cannot change the route
 * - local states that never touch the stored data ([S]-internal, while the
 *   scene drags): a shift of the free ends (moveLocal of a connector id),
 *   end overrides (setEndsLocal: retarget preview, free ends in a transform
 *   preview); an upsert of that connector, load() and clearLocal() end them
 *   ([C] reads the stored ends from get() for its actions).
 *
 * Group index (M2, SPEC-M1 §1.2 "(R20) Gruppieren"): #groups
 * Map<groupId, Set<id>> of the items with a `group`, kept in load/apply
 * (upsert, a change of group, remove); membersOf(groupId) lists them in
 * stacking order, groupSize(groupId) counts them without sorting. Whether a
 * group counts (two members at least) is model/groups.js's.
 *
 * The model lives outside any reactivity system and knows nothing about Konva.
 * Items returned by get() are the model's own objects: read, never mutate.
 */
import RBush from 'rbush'
import { isChShape, localToday } from './chrono.js'
import { BRACKET_STEP, bracketTop, chronoLine, eventSize, isChrono, lineYOf } from './chronoFrame.js'
import { CARD_STEP, LABEL_STEP, bracketRow } from './chronoZoom.js'
import { denseEvents, eventGeometry, settledBrackets } from './chronoView.js'
import { capSize, labelBox, normalizeEndpoint, routeConnector } from './connectors.js'
import { distToPolyline, pointInPolygon, rotatedBBox, toLocal } from './geometry.js'
import { fieldValue, layerRank, textPathOf, typeInfo } from './registry.js'
import { canon } from './paths.js'
import { mindmapLayout, nodeAtLayout } from './mindmap.js'
import { padExtent, padPartAt } from './pad.js'
import { distToStroke, pointsOf } from './ink.js'
import { colTop, hasLanes, isTimeline, laneHeadW } from './lanes.js'
import { planOf, planViews } from './planView.js'
import { isTlShape } from './timeline.js'
import { hasLabel, isImageKind, outlinePoints, shapeOf, symbolLabelBox } from './shapes.js'
import { isCovered } from './privateWriting.js'
import { isValidKey } from './zorder.js'
import { FRAME_EDGE_HIT_PX, FRAME_TITLE_BAND, FRAME_TITLE_SIZE, NOTE_SHADOWS } from './tokens.js'

/** (Job 528) The radius around an event's point on the line that hits the event (its largest point, 9, and a little). */
const EVENT_POINT_HIT = 12
// (job 551) the anchor of an event below the card step, screen px (it is drawn 3.5 px)
const ANCHOR_HIT_PX = 6

/**
 * @typedef {{id:string, t:string, x:number, y:number, w:number, h:number, r:number, z:string,
 *            parent:(string|null), data:Object, style:Object, group:(string|null),
 *            lock:({by:(string|null), name:(string|null)}|null)}} WireItem
 *   group and lock: M2 (SPEC-M1 §1.2 R20); the scene draws a lock symbol for a
 *   locked item (nodes/locks.js) and one outline per fully selected group
 *   ChangeField react (job 172): data.react changed (not counted as data); the
 *   scene paints the reaction rows in its overlay (nodes/reactions.js)
 * @typedef {'geom'|'z'|'parent'|'text'|'style'|'data'|'type'|'group'|'lock'|'react'} ChangeField
 * @typedef {{added:string[], removed:string[], updated:Map<string, Set<ChangeField>>,
 *            geometry:Set<string>, reordered:boolean}} ChangeSummary
 *   geometry = ids of items that existed before the call and whose absolute box
 *   changed (including descendants of a moved container), and connectors that
 *   existed before the call and whose route changed; new items are only in
 *   `added`, removed ones only in `removed`.
 * @typedef {{minX:number, minY:number, maxX:number, maxY:number, id:string, t:string}} IndexEntry
 * @typedef {{x:number, y:number, w:number, h:number, r:number}} AbsBox
 * @typedef {import('./connectors.js').ConnGeom} ConnGeom
 * @typedef {import('./connectors.js').LabelBox} LabelBox
 * @typedef {import('./connectors.js').Endpoint} Endpoint
 * @typedef {{geom:ConnGeom, label:(LabelBox|null)}} Route
 */

/** Deepest parent chain that is resolved (§6.2). */
const MAX_DEPTH = 8

/** rbush padding of a note: its drop shadows (job 259: the far one, 3 sigma + its offset). */
export const STICKY_PAD = Math.max(...NOTE_SHADOWS.map((s) => s.blur * 1.5 + Math.hypot(s.x, s.y)))
/**
 * (Job 259) The margin a note keeps as an obstacle of an elbow route: the
 * index padding of 0.4.0 (one shadow 0/2/8: 8 · 1.5 + 2), so routes do not
 * change with the softer, wider shadows (the far one is invisible that far out).
 */
const STICKY_OBSTACLE_PAD = 14
/** rbush padding of a frame: stroke on three sides, generous title band on top. */
const FRAME_PAD = 2
const FRAME_TITLE_PAD = FRAME_TITLE_SIZE * 1.8

const NUM_FIELDS = ['x', 'y', 'w', 'h', 'r']
const ENDS = Object.freeze(['start', 'end'])

/**
 * @param {unknown} v value
 * @return {boolean} true for a plain map (no array, no null)
 */
function isMap(v) {
	return v !== null && typeof v === 'object' && !Array.isArray(v)
}

/**
 * @param {object} o object
 * @param {string} k key
 * @return {boolean} own property
 */
function hasOwn(o, k) {
	return Object.prototype.hasOwnProperty.call(o, k)
}

/**
 * @param {unknown} t item type
 * @return {boolean} a routed type (connector: hit 'line', placement 'none')
 */
function isRouted(t) {
	return typeInfo(t).hit === 'line'
}

/**
 * @param {unknown} t item type
 * @return {boolean} (job 197) an elbow route runs around items of this type:
 *   all but connectors and frames (layer 'back')
 */
function isObstacle(t) {
	return !isRouted(t) && typeInfo(t).layer !== 'back'
}

/**
 * @param {string} id connector id
 * @param {Route} route its route
 * @return {IndexEntry|null} (job 197) its watch rectangle as an rbush entry, null without one
 */
function watchEntry(id, route) {
	const w = route?.geom?.watch
	if (!Array.isArray(w)) return null
	return { minX: w[0], minY: w[1], maxX: w[2], maxY: w[3], id, t: 'watch' }
}

/**
 * Own copy of a wire item with the fields the model relies on: finite numbers
 * (missing → 0), parent null when missing, data/style maps, group a string or
 * null, lock a map (with its by and name) or null. Unknown fields stay.
 *
 * @param {object} src WireItem from the replica or a snapshot
 * @return {WireItem}
 */
function normalize(src) {
	const it = structuredClone(src)
	for (const f of NUM_FIELDS) {
		if (typeof it[f] !== 'number' || !Number.isFinite(it[f])) {
			it[f] = 0
		}
	}
	if (it.parent === undefined || (it.parent !== null && typeof it.parent !== 'string')) {
		it.parent = null
	}
	if (!isMap(it.data)) it.data = {}
	if (!isMap(it.style)) it.style = {}
	if (typeof it.group !== 'string') it.group = null
	if (!isMap(it.lock)) it.lock = null
	if (typeof it.z !== 'string') it.z = null
	if (typeof it.t !== 'string') it.t = ''
	return it
}

/**
 * @param {unknown} v value
 * @return {string} canonical JSON (sorted keys, empty = absent)
 */
function canonJson(v) {
	return JSON.stringify(canon(v))
}

/**
 * @param {object} data data map
 * @param {Array<string|null>} keys level-1 keys to leave out (null entries are ignored)
 * @return {string} canonical JSON of data without those keys
 */
function dataJsonWithout(data, keys) {
	const drop = keys.filter((k) => k !== null && Object.prototype.hasOwnProperty.call(data, k))
	if (drop.length === 0) {
		return canonJson(data)
	}
	const copy = { ...data }
	for (const k of drop) delete copy[k]
	return canonJson(copy)
}

/**
 * What changed between two states of the same item.
 *
 * @param {WireItem} a before
 * @param {WireItem} b after
 * @return {Set<ChangeField>}
 */
function diffFields(a, b) {
	const out = new Set()
	if (a.t !== b.t) out.add('type')
	if (a.x !== b.x || a.y !== b.y || a.w !== b.w || a.h !== b.h || a.r !== b.r) out.add('geom')
	if (a.parent !== b.parent) out.add('parent')
	if (a.z !== b.z) out.add('z')
	if (canonJson(a.style) !== canonJson(b.style)) out.add('style')
	const tp = textPathOf(b.t)
	const textKey = tp !== null && tp.startsWith('data.') && tp.indexOf('.', 5) < 0 ? tp.slice(5) : null
	if (textKey !== null && canonJson(a.data[textKey] ?? null) !== canonJson(b.data[textKey] ?? null)) {
		out.add('text')
	}
	// (job 172) the reactions are a field of their own: the scene paints them in the overlay
	if (canonJson(a.data.react ?? null) !== canonJson(b.data.react ?? null)) out.add('react')
	if (dataJsonWithout(a.data, [textKey, 'react']) !== dataJsonWithout(b.data, [textKey, 'react'])) out.add('data')
	if (a.group !== b.group) out.add('group')
	if (JSON.stringify(a.lock ?? null) !== JSON.stringify(b.lock ?? null)) out.add('lock')
	return out
}

/**
 * @param {AbsBox} a box
 * @param {AbsBox} b box
 * @return {boolean} equal geometry
 */
function sameBox(a, b) {
	return a.x === b.x && a.y === b.y && a.w === b.w && a.h === b.h && a.r === b.r
}

/**
 * @param {number[]} a flat numbers
 * @param {number[]} b flat numbers
 * @return {boolean} equal lists
 */
function sameList(a, b) {
	if (a.length !== b.length) return false
	for (let i = 0; i < a.length; i++) {
		if (a[i] !== b[i]) return false
	}
	return true
}

/**
 * @param {Route|null|undefined} a route
 * @param {Route|null|undefined} b route
 * @return {boolean} same drawn geometry (route kind and points, label box)
 */
function sameRoute(a, b) {
	if (!a || !b) return !a && !b
	if (a.geom.kind !== b.geom.kind || !sameList(a.geom.points, b.geom.points)) return false
	const la = a.label
	const lb = b.label
	if (!la || !lb) return !la && !lb
	return la.x === lb.x && la.y === lb.y && la.w === lb.w && la.h === lb.h
}

/**
 * @param {object} it WireItem of a shape
 * @return {number} half its stroke width (rbush padding and hit tolerance), 0 without a stroke
 */
function halfStroke(it) {
	const sw = fieldValue(it, 'style.strokeWidth')
	return typeof sw === 'number' && sw > 0 ? sw / 2 : 0
}

/**
 * Point test of a shape in its local frame (SHAPES[kind].hit): the inside
 * always hits (fillOpacity does not matter), the tolerance widens the outline.
 *
 * @param {unknown} kind data.kind (unknown kinds hit like rect)
 * @param {number} lx local x (origin top-left of the unrotated box)
 * @param {number} ly local y
 * @param {number} w width
 * @param {number} h height
 * @param {number} tol tolerance (world)
 * @return {boolean}
 */
export function hitShape(kind, lx, ly, w, h, tol) {
	const mode = shapeOf(kind).hit
	if (mode === 'ellipse') {
		const rx = w / 2 + tol
		const ry = h / 2 + tol
		if (!(rx > 0) || !(ry > 0)) return false
		const dx = (lx - w / 2) / rx
		const dy = (ly - h / 2) / ry
		return dx * dx + dy * dy <= 1
	}
	if (mode === 'polygon') {
		if (lx < -tol || ly < -tol || lx > w + tol || ly > h + tol) return false
		const pts = outlinePoints(kind, w, h)
		if (pointInPolygon(lx, ly, pts)) return true
		return tol > 0 && distToPolyline(lx, ly, [...pts, pts[0], pts[1]]) <= tol
	}
	return lx >= -tol && ly >= -tol && lx <= w + tol && ly <= h + tol
}

/**
 * @param {object|undefined} it WireItem
 * @return {boolean} (job 170) a shape without fill: style.fillOpacity 0 (a missing or
 *   invalid value counts as its default 100, filled); (job 203) never an own shape
 *   (kind image): its picture is its inside
 */
export function isUnfilledShape(it) {
	return it?.t === 'shape' && fieldValue(it, 'style.fillOpacity') === 0 && !isImageKind(fieldValue(it, 'data.kind'))
}

/**
 * @param {object|undefined} it WireItem
 * @param {{w:number, h:number}} a its absolute box
 * @return {{x:number, y:number, w:number, h:number, fs:number, lines:number, wrapW:number}|null}
 *   (job 211) the label of a symbol, BPMN event or gateway in its own coordinates
 *   (shapes.js symbolLabelBox), null for any other item or a blank text
 */
export function shapeLabelOf(it, a) {
	if (it?.t !== 'shape' || !a) return null
	return symbolLabelBox(fieldValue(it, 'data.kind'), fieldValue(it, 'data.text'), fieldValue(it, 'style.fontSize'), a.w, a.h, fieldValue(it, 'data.labelSide'), fieldValue(it, 'data.labelShift'))
}

/**
 * @param {object|undefined} it WireItem
 * @param {{w:number, h:number}} a its absolute box
 * @return {number} (job 211) how far the label of a symbol, BPMN event or gateway reaches below
 *   its box (world units, along the item's own axis); 0 without one
 */
export function labelReach(it, a) {
	const l = shapeLabelOf(it, a)
	return l ? Math.max(0, l.y + l.h - a.h) : 0
}

/** (Job 365) The side of the box whose "+" a label on data.labelSide covers. */
const PLUS_OF_SIDE = Object.freeze({ below: 'b', belowRight: 'b', above: 't', right: 'r', left: 'l' })

/**
 * @param {object|undefined} it WireItem
 * @param {{w:number, h:number}} a its absolute box
 * @return {{t: number, r: number, b: number, l: number}} (job 365) how far the label of a symbol,
 *   BPMN event or gateway reaches beyond the side of its box where it stands (world units, along
 *   the item's own axes), 0 on the other sides and without a label
 */
export function labelReachSides(it, a) {
	const out = { t: 0, r: 0, b: 0, l: 0 }
	const l = shapeLabelOf(it, a)
	if (!l) return out
	const side = PLUS_OF_SIDE[fieldValue(it, 'data.labelSide')] ?? 'b'
	const reach = { t: -l.y, r: l.x + l.w - a.w, b: l.y + l.h - a.h, l: -l.x }[side]
	out[side] = Math.max(0, reach)
	return out
}

/**
 * @param {number} x x
 * @param {number} y y
 * @param {{x:number, y:number, w:number, h:number}|null|undefined} r rectangle (w, h ≥ 0)
 * @param {number} grow added on every side
 * @return {boolean} (job 177) r grown by grow holds (x, y); false without a valid r
 */
function inRect(x, y, r, grow) {
	if (!r || ![r.x, r.y, r.w, r.h].every(Number.isFinite)) return false
	return x >= r.x - grow && y >= r.y - grow && x <= r.x + r.w + grow && y <= r.y + r.h + grow
}

/**
 * (job 170) The empty inside of a shape without fill in its local frame: the
 * inside of its outline shrunk by `band` (rect, roundRect and unknown kinds
 * the box (band, band)–(w − band, h − band); ellipse the ellipse with the same
 * centre and the half-axes w/2 − band, h/2 − band; the polygon kinds the
 * points inside the polygon farther than band from its outline). None when
 * w or h is at most 2 · band.
 *
 * @param {unknown} kind data.kind (unknown kinds count as rect)
 * @param {number} lx local x (origin top-left of the unrotated box)
 * @param {number} ly local y
 * @param {number} w width
 * @param {number} h height
 * @param {number} band width of the border band inside the outline (world)
 * @return {boolean} the point lies in the empty inside
 */
export function inHollow(kind, lx, ly, w, h, band) {
	if (!(w > 2 * band) || !(h > 2 * band)) return false
	const mode = shapeOf(kind).hit
	if (mode === 'ellipse') {
		const dx = (lx - w / 2) / (w / 2 - band)
		const dy = (ly - h / 2) / (h / 2 - band)
		return dx * dx + dy * dy < 1
	}
	if (mode === 'polygon') {
		const pts = outlinePoints(kind, w, h)
		return pointInPolygon(lx, ly, pts) && distToPolyline(lx, ly, [...pts, pts[0], pts[1]]) > band
	}
	return lx > band && ly > band && lx < w - band && ly < h - band
}

/**
 * @param {{x:number, y:number, w:number, h:number}} rect possibly with negative w/h
 * @return {{minX:number, minY:number, maxX:number, maxY:number}}
 */
function normRect(rect) {
	const x0 = rect.x
	const y0 = rect.y
	const x1 = rect.x + rect.w
	const y1 = rect.y + rect.h
	return { minX: Math.min(x0, x1), minY: Math.min(y0, y1), maxX: Math.max(x0, x1), maxY: Math.max(y0, y1) }
}

export class SceneModel {
	/** @type {Map<string, WireItem>} */
	#items = new Map()
	/** @type {Map<string, AbsBox>} */
	#abs = new Map()
	/** declared parent → children (also for parents that are unknown) @type {Map<string, Set<string>>} */
	#kids = new Map()
	/** @type {Map<string, IndexEntry>} */
	#entries = new Map()
	#tree = new RBush(16)
	/** preview boxes for routing @type {((id:string) => (AbsBox|null))|null} */
	#boxResolver = null
	/** (job 195) the layout of a mind map for hit mode 'tree' (the scene's, as drawn), see setTreeLayout */
	#treeLayout = null
	/** (job 195) item object → its layout with estimateNodeSize, without a scene */
	#treeCache = new WeakMap()
	/** bound item → connectors (also for items that are not known yet) @type {Map<string, Set<string>>} */
	#links = new Map()
	/** connector → its route; absent = no geometry (unknown target) @type {Map<string, Route>} */
	#conn = new Map()
	/** connector → last docked points of its ends (fallback for a vanished target) */
	#last = new Map()
	/** connector → local shift of its free ends while dragged @type {Map<string, {dx:number, dy:number}>} */
	#shift = new Map()
	/** connector → local end overrides (retarget, transform preview) @type {Map<string, {start?:Endpoint, end?:Endpoint}>} */
	#localEnds = new Map()
	/** group id → its items (M2, R20 Gruppieren) @type {Map<string, Set<string>>} */
	#groups = new Map()
	/** (job 197) watch rectangles of elbow connectors (connectors.elbowPlan) */
	#watch = new RBush(16)
	/** (job 197) connector → its entry in #watch @type {Map<string, IndexEntry>} */
	#watchEntries = new Map()
	/**
	 * (job 577) what the hit test of an event needs of its whole chronology (#chronoEventHit), kept until the
	 * next change of the model: every method that changes #items or #abs clears it
	 * @type {Map<string, {today: string, line: object, dense: Set<string>|null}>}
	 */
	#chronoHit = new Map()
	/**
	 * (Job 620) The stored x, y and w of the items a local preview moved or sized (moveLocal, setBoxesLocal), until
	 * their upsert, their removal, load() or the preview taking them back: a chronology reads from them whether it
	 * was laid with squeezed gaps (chronoFrame.js laidWithGaps), which a drag must not change.
	 */
	#storedBox = new Map()
	/**
	 * (Job 626) The items of a chronology that show elsewhere than stored (chronoView.js settledBrackets), as they
	 * arrived: their y and h (a chronology: h and data.chLine) in #items are the shown ones.
	 *
	 * @type {Map<string, WireItem>}
	 */
	#stored = new Map()
	/**
	 * (job 591) the text boxes each dependency's route was made with (#labelKey; none: no entry)
	 * @type {Map<string, string>}
	 */
	#beside = new Map()
	/**
	 * (job 591) the views of the project plans asked while routing (planView.js), kept for one load or #recompute
	 * @type {Map<string, object|null>}
	 */
	#planViews = new Map()
	/** (Job 774) The model of an export with uncut texts: its dependencies keep out of the labels as that export draws them. */
	uncut = false

	/**
	 * (Job 615) plan id → its top bar {z, id} by (z, id), or null for a plan
	 * without bars; dropped by load() and apply(), the only places where z,
	 * parent and kind change.
	 *
	 * @type {Map<string, {z:string, id:string}|null>}
	 */
	#topBar = new Map()
	/** (job 658) the chains of #containerChain, cleared with every change */
	#chains = new Map()
	/** (job 658) every item's place in the stacking order, null after a change of the order */
	#ranks = null

	/**
	 * Bulk load (snapshot or resync): replaces everything (local connector
	 * states included).
	 *
	 * @param {WireItem[]} items wire items, any order
	 */
	load(items) {
		this.#chronoHit.clear()
		this.#storedBox.clear()
		this.#beside.clear()
		this.#planViews.clear()
		this.#topBar.clear()
		this.#chains.clear()
		this.#ranks = null
		this.#items.clear()
		this.#abs.clear()
		this.#kids.clear()
		this.#entries.clear()
		this.#tree.clear()
		this.#links.clear()
		this.#conn.clear()
		this.#last.clear()
		this.#shift.clear()
		this.#localEnds.clear()
		this.#groups.clear()
		this.#watch.clear()
		this.#watchEntries.clear()
		this.#stored.clear()
		for (const src of this.#settle(items ?? [], [])) {
			if (!src || typeof src.id !== 'string') continue
			const old = this.#items.get(src.id)
			if (old) {
				this.#unlinkKid(old.parent, src.id)
				this.#unlinkEnds(src.id, old)
				this.#unlinkGroup(old.group, src.id)
			}
			const it = normalize(src)
			this.#items.set(it.id, it)
			this.#linkKid(it.parent, it.id)
			this.#linkEnds(it.id, it)
			this.#linkGroup(it.group, it.id)
		}
		const entries = []
		const routed = []
		for (const [id, it] of this.#items) {
			const a = this.#computeAbs(id)
			this.#abs.set(id, a)
			if (isRouted(it.t)) {
				routed.push(id)
				continue
			}
			const e = this.#makeEntry(id, a)
			this.#entries.set(id, e)
			entries.push(e)
		}
		// (job 197) the items first: elbow routes ask the index for obstacles
		this.#tree.load(entries)
		const lines = []
		const watches = []
		for (const id of routed) {
			const route = this.#route(id)
			if (!route) continue
			this.#conn.set(id, route)
			const e = this.#connEntry(id, route)
			this.#entries.set(id, e)
			lines.push(e)
			const w = watchEntry(id, route)
			if (w) {
				this.#watchEntries.set(id, w)
				watches.push(w)
			}
		}
		this.#tree.load(lines)
		this.#watch.load(watches)
	}

	/**
	 * Applies full item states and removals (generic: whole objects).
	 * Removals are processed first, then upserts; the result does not depend on
	 * the order within either list. Connectors attached to anything whose box
	 * changed are routed anew; an upsert of a connector ends its local state.
	 *
	 * @param {{upserts?:WireItem[], removes?:string[]}} change full items and ids to drop
	 * @return {ChangeSummary}
	 */
	apply({ upserts = [], removes = [] } = {}) {
		this.#chronoHit.clear()
		this.#topBar.clear()
		this.#chains.clear()
		const summary = { added: [], removed: [], updated: new Map(), geometry: new Set(), reordered: false }
		const dirty = new Set()
		const added = new Set()
		const touched = new Set()
		const goneEntries = []
		const all = this.#settle(upserts, removes)
		// (job 591) the containers a change happens in: a plan's dependencies follow the texts of its bars
		const plans = new Set()
		// (job 782) a dependency's tip takes room from the text before the bar it enters
		const entered = (it) => plans.add(this.#items.get(it?.data?.end?.item)?.parent ?? null)
		for (const id of removes) {
			const it = this.#items.get(id)
			if (!it) continue
			plans.add(it.parent)
			entered(it)
			this.#items.delete(id)
			this.#storedBox.delete(id)
			this.#unlinkKid(it.parent, id)
			this.#unlinkEnds(id, it)
			this.#unlinkGroup(it.group, id)
			this.#abs.delete(id)
			this.#dropConnState(id)
			const e = this.#entries.get(id)
			if (e) {
				this.#tree.remove(e)
				this.#entries.delete(id)
				goneEntries.push(e)
			}
			summary.removed.push(id)
			touched.add(id)
			// Children keep their declared parent and now lie at the root.
			const kids = this.#kids.get(id)
			if (kids) {
				for (const k of kids) dirty.add(k)
			}
		}
		for (const src of all) {
			if (!src || typeof src.id !== 'string') continue
			const it = normalize(src)
			const old = this.#items.get(it.id)
			entered(old)
			entered(it)
			if (!old) {
				this.#items.set(it.id, it)
				this.#linkKid(it.parent, it.id)
				this.#linkEnds(it.id, it)
				this.#linkGroup(it.group, it.id)
				summary.added.push(it.id)
				added.add(it.id)
				dirty.add(it.id)
				continue
			}
			const fields = diffFields(old, it)
			if (isRouted(old.t) || isRouted(it.t)) {
				// the stored state arrived: the local drag state of this connector ends
				if (this.#shift.delete(it.id) || this.#localEnds.delete(it.id)) dirty.add(it.id)
			}
			if (fields.size === 0) continue
			this.#items.set(it.id, it)
			plans.add(old.parent).add(it.parent).add(it.id)
			if (fields.has('parent')) {
				this.#unlinkKid(old.parent, it.id)
				this.#linkKid(it.parent, it.id)
				// (job 591) a bar that leaves or joins a plan: its dependencies route anew
				for (const c of this.#links.get(it.id) ?? []) if (this.#items.has(c)) dirty.add(c)
			}
			if (fields.has('data') || fields.has('type')) {
				this.#unlinkEnds(it.id, old)
				this.#linkEnds(it.id, it)
			}
			if (fields.has('group')) {
				this.#unlinkGroup(old.group, it.id)
				this.#linkGroup(it.group, it.id)
			}
			const prev = summary.updated.get(it.id)
			summary.updated.set(it.id, prev ? new Set([...prev, ...fields]) : fields)
			if (fields.has('geom') || fields.has('parent') || fields.has('type')) dirty.add(it.id)
			// the rbush padding of a shape is half its stroke width
			else if (fields.has('style') && typeInfo(it.t).pad === 'stroke') dirty.add(it.id)
			// (job 211) and its entry holds the label of a symbol, BPMN event or gateway (text, kind)
			else if ((fields.has('text') || fields.has('data')) && it.t === 'shape' && (hasLabel(fieldValue(old, 'data.kind')) || hasLabel(fieldValue(it, 'data.kind')))) dirty.add(it.id)
			// a connector's route, caps and label box follow its data, style and label
			else if (isRouted(it.t)) dirty.add(it.id)
			if (fields.has('type') && isRouted(old.t) && !isRouted(it.t)) this.#dropConnState(it.id)
			// (job 658) an item that changes its parent changes its place in the tree order
			if (fields.has('z') || fields.has('type') || fields.has('parent')) summary.reordered = true
			// (job 615) a bar or milestone that joins or leaves a plan or changes its kind moves the plan's milestones
			if ((fields.has('parent') || fields.has('data')) && (isTlShape(old) || isTlShape(it))) summary.reordered = true
		}
		this.#recompute(dirty, added, summary.geometry, touched, goneEntries, plans)
		// (job 658) the ranks hold until the order changes
		if (summary.reordered || summary.added.length > 0 || summary.removed.length > 0) this.#ranks = null
		return summary
	}

	/**
	 * (Job 626) Puts the brackets of the chronologies a change touches where they show (settledBrackets), and keeps
	 * what is stored for stored(). An item of the change ends its local preview (#storedBox); one that only follows
	 * its chronology keeps it.
	 *
	 * @param {WireItem[]} upserts the change's items
	 * @param {string[]} removes the ids it drops
	 * @return {WireItem[]} the items as shown, with those their chronology shows elsewhere now (a removed one: undefined)
	 */
	#settle(upserts, removes) {
		const inc = new Map()
		const kidsIn = new Map()
		const frames = new Set()
		const touch = (it) => {
			if (it?.t === 'frame') frames.add(it.id)
			if (it?.parent) frames.add(it.parent)
		}
		for (const id of removes) {
			touch(this.#items.get(id))
			inc.set(id)
			this.#stored.delete(id)
		}
		for (const it of upserts) {
			if (!it || typeof it.id !== 'string') continue
			touch(this.#items.get(it.id))
			touch(it)
			inc.set(it.id, it)
			if (kidsIn.has(it.parent)) kidsIn.get(it.parent).push(it.id)
			else kidsIn.set(it.parent, [it.id])
			this.#stored.delete(it.id)
			this.#storedBox.delete(it.id)
		}
		// (a removed one: undefined)
		const now = (id) => {
			if (inc.has(id)) return inc.get(id)
			const it = this.stored(id)
			// one in a local preview counts where it lay before
			return this.#stored.has(id) || !this.#storedBox.has(id) ? it : { ...it, ...this.#storedBox.get(id) }
		}
		const out = new Map(inc)
		for (const fid of frames) {
			const f = now(fid)
			const chrono = isChrono(f)
			if (!chrono && this.#stored.size === 0) continue
			const kids = [...new Set([...(this.#kids.get(fid) ?? []), ...(kidsIn.get(fid) ?? [])])].map(now).filter((c) => c?.parent === fid && isChShape(c))
			const show = chrono ? settledBrackets(f, kids) : new Map()
			for (const it of f ? [f, ...kids] : kids) {
				const p = show.get(it.id)
				if (!p && !this.#stored.has(it.id)) continue
				const cur = inc.get(it.id) ?? this.#items.get(it.id)
				// back as stored: no y of a chronology
				const next = { ...cur, ...(p ?? { h: it.h, data: it.data }) }
				if (it !== f) {
					const y = p?.y ?? it.y
					// one in a local preview keeps its way
					const b = inc.has(it.id) ? null : this.#storedBox.get(it.id)
					next.y = b ? cur.y + y - b.y : y
					if (b) b.y = y
				}
				if (p) this.#stored.set(it.id, it)
				else this.#stored.delete(it.id)
				out.set(it.id, next)
			}
		}
		return [...out.values()]
	}

	/**
	 * @param {string} id item id
	 * @return {WireItem|undefined} (job 626) the item as stored: as get(), but a period, an event's card below the
	 *   line or a chronology that shows elsewhere than stored (settledBrackets) with its stored y, h and data.chLine
	 */
	stored(id) {
		return this.#stored.get(id) ?? this.#items.get(id)
	}

	/**
	 * (Job 626) Where an item is drawn: its box, but the bracket of a period below the card step in its row under the
	 * years in screen size (chronoZoom.js bracketRow; its level from its place, as settledBrackets lays it).
	 *
	 * @param {string} id item id
	 * @param {number|null} scale the camera scale (null: the box)
	 * @param {object} [a] its box (absolute), e.g. during a local preview
	 * @return {object} a itself, or a copy with the y and h of the row (12 screen px high)
	 */
	drawnBox(id, scale, a = this.abs(id)) {
		const it = this.#items.get(id)
		const f = this.#items.get(it?.parent)
		if (!((scale ?? 1) < CARD_STEP && it?.data.kind === 'chPeriod' && isChrono(f))) return a
		const L = lineYOf(f.data, f.h)
		const row = bracketRow(Math.max(0, Math.round((it.y - L - bracketTop(0)) / BRACKET_STEP)), scale, f.h - L)
		return { ...a, y: a.y - it.y + L + row.y - 6 / scale, h: 12 / scale }
	}

	/**
	 * Moves items during a local drag, without ops. Descendants follow, and so
	 * do the connectors attached to them (re-routed). A connector id among
	 * `ids` shifts its FREE ends locally (bound ends follow their targets);
	 * its stored data stays untouched until its upsert arrives.
	 *
	 * @param {Iterable<string>} ids items to move (normally the top-level selection)
	 * @param {number} dx world delta x
	 * @param {number} dy world delta y
	 * @return {Set<string>} ids whose absolute box or route changed
	 */
	moveLocal(ids, dx, dy) {
		this.#chronoHit.clear()
		const geometry = new Set()
		if (!Number.isFinite(dx) || !Number.isFinite(dy) || (dx === 0 && dy === 0)) {
			return geometry
		}
		const dirty = new Set()
		for (const id of ids) {
			const it = this.#items.get(id)
			if (!it) continue
			if (isRouted(it.t)) {
				const s = this.#shift.get(id) ?? { dx: 0, dy: 0 }
				const next = { dx: s.dx + dx, dy: s.dy + dy }
				if (next.dx === 0 && next.dy === 0) this.#shift.delete(id)
				else this.#shift.set(id, next)
			} else {
				this.#keepStored(id, it)
				it.x += dx
				it.y += dy
				this.#dropStored(id, it)
			}
			dirty.add(id)
		}
		this.#recompute(dirty, new Set(), geometry)
		return geometry
	}

	/**
	 * Transformer preview (SPEC-M1 §6.2, §6.3): sets the box of items locally,
	 * without ops, like moveLocal for a drag. Values are RELATIVE (x/y to the
	 * parent, as stored); only the finite fields of each entry change.
	 * `fontSize` (text items, corner handles) sets style.fontSize locally, null
	 * removes it again (Esc restores the stored state). Descendants follow.
	 * Only while a transform runs: the session's next upsert of these ids
	 * replaces the local values. Connectors (no box) are skipped.
	 *
	 * @param {Map<string, {x?:number, y?:number, w?:number, h?:number, r?:number, fontSize?:(number|null)}>} map relative boxes
	 * @return {Set<string>} ids whose absolute box (or font size) changed,
	 *   plus the connectors attached to them whose route changed
	 */
	setBoxesLocal(map) {
		this.#chronoHit.clear()
		const geometry = new Set()
		const dirty = new Set()
		for (const [id, b] of map ?? []) {
			const it = this.#items.get(id)
			if (!it || !b || typeof b !== 'object' || isRouted(it.t)) continue
			this.#keepStored(id, it)
			for (const f of NUM_FIELDS) {
				if (typeof b[f] === 'number' && Number.isFinite(b[f])) it[f] = b[f]
			}
			this.#dropStored(id, it)
			if (Object.prototype.hasOwnProperty.call(b, 'fontSize')) {
				const fs = b.fontSize
				const cur = it.style.fontSize
				if (typeof fs === 'number' && Number.isFinite(fs) && fs !== cur) {
					it.style = { ...it.style, fontSize: fs }
					geometry.add(id)
				} else if (fs === null && cur !== undefined) {
					const style = { ...it.style }
					delete style.fontSize
					it.style = style
					geometry.add(id)
				}
			}
			dirty.add(id)
		}
		this.#recompute(dirty, new Set(), geometry)
		return geometry
	}

	/**
	 * @param {string} id an item about to change locally
	 * @param {object} it the item
	 */
	#keepStored(id, it) {
		if (!this.#storedBox.has(id)) this.#storedBox.set(id, { x: it.x, y: it.y, w: it.w })
	}

	/**
	 * @param {string} id an item changed locally
	 * @param {object} it the item: back at its stored x, y and w, it is no longer kept
	 */
	#dropStored(id, it) {
		const s = this.#storedBox.get(id)
		if (s && Math.abs(it.x - s.x) < 1e-6 && Math.abs(it.y - s.y) < 1e-6 && Math.abs(it.w - s.w) < 1e-6) this.#storedBox.delete(id)
	}

	/**
	 * @param {string} id an item
	 * @return {{x: number, y: number, w: number}|null} (job 620) its stored x, y and w while a local preview holds it elsewhere
	 *   (moveLocal, setBoxesLocal), null when it lies as stored
	 */
	storedBox(id) {
		return this.#storedBox.get(id) ?? null
	}

	/**
	 * Local end overrides of connectors ([S]-internal: retarget preview, free
	 * ends in a transform preview): an end given here is routed instead of
	 * the stored one, null removes that end's override. The stored data stays
	 * untouched; an upsert of the connector, load() or clearLocal() end it.
	 *
	 * @param {Map<string, {start?:(Endpoint|null), end?:(Endpoint|null)}>} map connector → ends
	 * @return {Set<string>} connectors whose route changed
	 */
	setEndsLocal(map) {
		this.#chronoHit.clear()
		const geometry = new Set()
		const dirty = new Set()
		for (const [id, ends] of map ?? []) {
			const it = this.#items.get(id)
			if (!it || !isRouted(it.t) || !isMap(ends)) continue
			const cur = { ...(this.#localEnds.get(id) ?? {}) }
			for (const which of ENDS) {
				if (!hasOwn(ends, which)) continue
				const ep = ends[which] === null ? null : normalizeEndpoint(ends[which])
				if (ep === null) delete cur[which]
				else cur[which] = ep
			}
			if (Object.keys(cur).length === 0) this.#localEnds.delete(id)
			else this.#localEnds.set(id, cur)
			dirty.add(id)
		}
		this.#recompute(dirty, new Set(), geometry)
		return geometry
	}

	/**
	 * Ends the local states (free-end shift, end overrides) of the given
	 * connectors, or of all; their stored ends route again.
	 *
	 * @param {Iterable<string>} [ids] connectors (default: every connector with a local state)
	 * @return {Set<string>} connectors whose route changed
	 */
	clearLocal(ids = null) {
		this.#chronoHit.clear()
		const list = ids === null ? new Set([...this.#shift.keys(), ...this.#localEnds.keys()]) : new Set(ids)
		const dirty = new Set()
		for (const id of list) {
			const a = this.#shift.delete(id)
			const b = this.#localEnds.delete(id)
			if ((a || b) && this.#items.has(id)) dirty.add(id)
		}
		const geometry = new Set()
		this.#recompute(dirty, new Set(), geometry)
		return geometry
	}

	/**
	 * Routes the connectors attached to these items (or their descendants)
	 * anew ([S]-internal): after the box resolver's answers changed (remote
	 * drag previews start, move or end).
	 *
	 * @param {Iterable<string>} ids items
	 * @return {Set<string>} connectors whose route changed
	 */
	reroute(ids) {
		const geometry = new Set()
		this.#recompute(new Set(this.connectorsOf(ids)), new Set(), geometry)
		return geometry
	}

	/**
	 * Connectors attached to the given items or their descendants (frame
	 * cascade), known or not (a connector is listed as soon as it names the item).
	 *
	 * @param {Iterable<string>} ids item ids
	 * @return {Set<string>} connector ids
	 */
	connectorsOf(ids) {
		const out = new Set()
		const seen = new Set()
		const add = (id) => {
			if (seen.has(id)) return
			seen.add(id)
			const set = this.#links.get(id)
			if (!set) return
			for (const c of set) {
				if (this.#items.has(c)) out.add(c)
			}
		}
		for (const id of ids ?? []) {
			add(id)
			for (const d of this.descendantsOf(id)) add(d)
		}
		return out
	}

	/**
	 * Routed geometry of a connector (ConnGeom, connectors.js): the model's own
	 * object, read only. null for other items and for a connector whose
	 * target has never been known.
	 *
	 * @param {string} id connector id
	 * @return {ConnGeom|null}
	 */
	geometryOf(id) {
		return this.#conn.get(id)?.geom ?? null
	}

	/**
	 * Route of a connector with its estimated label box ([S]-internal: node,
	 * selection outline, label editor). Read only.
	 *
	 * @param {string} id connector id
	 * @return {Route|null}
	 */
	routeOf(id) {
		return this.#conn.get(id) ?? null
	}

	/**
	 * Preview boxes (remote drag preview) for routing attached connectors:
	 * fn(id) answers an ABSOLUTE box for an item that is shown elsewhere than
	 * its model box, null otherwise. Changing the answers needs reroute(ids).
	 *
	 * @param {((id:string) => (AbsBox|null))|null} fn resolver or null
	 */
	setBoxResolver(fn) {
		this.#boxResolver = typeof fn === 'function' ? fn : null
	}

	/**
	 * (Job 197) The obstacles of an elbow route (connectors.js `obstacles`):
	 * a query answering the index entries ([x0, y0, x1, y1], the drawn extent)
	 * of the items that touch a rectangle, except connectors, frames and the
	 * given items (the connector's own targets). Items are where the model
	 * has them (a remote drag preview does not count).
	 *
	 * @param {Iterable<string>} [skip] items that are no obstacle
	 * @return {(x0:number, y0:number, x1:number, y1:number) => number[][]}
	 */
	obstaclesFor(skip = []) {
		const not = new Set(skip ?? [])
		return (x0, y0, x1, y1) => {
			const out = []
			for (const e of this.#tree.search({ minX: x0, minY: y0, maxX: x1, maxY: y1 })) {
				if (not.has(e.id) || !isObstacle(e.t)) continue
				const k = e.t === 'sticky' ? STICKY_PAD - STICKY_OBSTACLE_PAD : 0
				const r = [e.minX + k, e.minY + k, e.maxX - k, e.maxY - k]
				if (r[0] <= x1 && r[2] >= x0 && r[1] <= y1 && r[3] >= y0) out.push(r)
			}
			return out
		}
	}

	/**
	 * (Job 195) Where hit mode 'tree' takes the layout of a mind map from:
	 * the scene hands its layout as drawn (measured texts, a local preview);
	 * without one (null) it is mindmapLayout with estimateNodeSize.
	 *
	 * @param {((id: string) => (object|null))|null} fn layout of a mind map id, null: none
	 */
	setTreeLayout(fn) {
		this.#treeLayout = typeof fn === 'function' ? fn : null
	}

	/**
	 * @param {string} id mind map id
	 * @return {object|null} its layout for the hit test (model/mindmap.js mindmapLayout)
	 */
	treeLayoutOf(id) {
		const it = this.#items.get(id)
		if (!it) return null
		if (this.#treeLayout !== null) {
			const l = this.#treeLayout(id)
			if (l) return l
		}
		let l = this.#treeCache.get(it)
		if (!l) {
			l = mindmapLayout(it)
			this.#treeCache.set(it, l)
		}
		return l
	}

	/**
	 * @param {string} id item id
	 * @return {WireItem|undefined} the model's own object (do not mutate)
	 */
	get(id) {
		return this.#items.get(id)
	}

	/**
	 * @param {string} id item id
	 * @return {boolean}
	 */
	has(id) {
		return this.#items.has(id)
	}

	/** @return {number} number of items */
	get size() {
		return this.#items.size
	}

	/** @return {IterableIterator<string>} all item ids (insertion order) */
	ids() {
		return this.#items.keys()
	}

	/**
	 * @param {string} id item id
	 * @return {AbsBox|null} absolute box (parent offsets resolved), a copy;
	 *   for a connector its stored 0 × 0 box (rule 12; the route: geometryOf)
	 */
	abs(id) {
		const a = this.#abs.get(id)
		return a ? { x: a.x, y: a.y, w: a.w, h: a.h, r: a.r } : null
	}

	/**
	 * @param {string} id item id
	 * @return {{minX:number, minY:number, maxX:number, maxY:number}|null} padded index box (render bounds)
	 */
	bboxOf(id) {
		const e = this.#entries.get(id)
		return e ? { minX: e.minX, minY: e.minY, maxX: e.maxX, maxY: e.maxY } : null
	}

	/**
	 * Index entries intersecting a world rectangle (unordered, padded boxes).
	 *
	 * @param {number} minX left
	 * @param {number} minY top
	 * @param {number} maxX right
	 * @param {number} maxY bottom
	 * @return {IndexEntry[]}
	 */
	query(minX, minY, maxX, maxY) {
		return this.#tree.search({ minX, minY, maxX, maxY })
	}

	/**
	 * Topmost item under a world point, precise per registry hit mode:
	 * 'box' = the (rotated) box; 'frameEdge' = title band above the frame plus
	 * a border band, the inside is empty canvas ((job 199) but for the head
	 * column of a frame with lanes, model/lanes.js laneHeadW, and (job 208) the
	 * head row of its columns, colTop); 'shape' = SHAPES[kind].hit;
	 * 'line' = the routed connector line, its caps and its label box; (job
	 * 188) 'pad' = (0, 0)–(w, h + 12) of a note pad (model/pad.js, job 263); (job
	 * 195) 'tree' = a node or a fold dot of a mind map (treeLayoutOf); (job 273)
	 * 'ink' = the line of a pen stroke (model/ink.js distToStroke).
	 * (Job 616) A dependency of a project plan (a connector that starts at a
	 * bar or milestone of it) that is the topmost hit yields to a milestone of that
	 * plan whose diamond (not the label box below it) the point hits with the
	 * same tolerance.
	 *
	 * @param {number} wx world x
	 * @param {number} wy world y
	 * @param {number} [tolWorld] tolerance in world units (4 px / scale for a mouse, 12 px / scale for touch)
	 * @param {{edgeWorld?:number, accept?:((id:string) => boolean), hollow?:boolean, scale?:number,
	 *          textRect?:((id:string) => ({x:number, y:number, w:number, h:number}|null)),
	 *          tabWidth?:((id:string) => (number|null))}} [opts] width of the frame
	 *   border band in world units (the scene passes FRAME_EDGE_HIT_PX / scale; default
	 *   FRAME_EDGE_HIT_PX); accept: only items it accepts count (e.g. bindable targets);
	 *   hollow (job 170): a shape without fill (isUnfilledShape) hits only in its border band,
	 *   its inside shrunk by edgeWorld + tolerance + half its stroke is empty canvas (inHollow),
	 *   so the point goes on to the items below it; textRect (job 177, only with hollow): the
	 *   text block of such a shape in its own coordinates (origin top-left of the unrotated
	 *   box) or null, asked only for a point in its empty inside: that block grown by the
	 *   tolerance on every side (its text zone) hits the shape too; tabWidth (job 252): the
	 *   width of the tab a frame shows above its top edge (null or ≤ 0: none); then above the
	 *   frame only that tab, widened by the tolerance (at most the frame's width), hits, not
	 *   the whole title band; scale (job 551): the camera scale, below the card step (chronoZoom.js
	 *   CARD_STEP) an event of a chronology hits only by its anchor, below the label step not at all
	 * @return {string|null} item id
	 */
	hitTest(wx, wy, tolWorld = 0, opts = {}) {
		const tol = Number.isFinite(tolWorld) && tolWorld > 0 ? tolWorld : 0
		const edge = Number.isFinite(opts.edgeWorld) && opts.edgeWorld >= 0 ? opts.edgeWorld : FRAME_EDGE_HIT_PX
		const accept = typeof opts.accept === 'function' ? opts.accept : null
		const hollow = opts.hollow === true
		const textRect = hollow && typeof opts.textRect === 'function' ? opts.textRect : null
		const tabWidth = typeof opts.tabWidth === 'function' ? opts.tabWidth : null
		const scale = Number.isFinite(opts.scale) && opts.scale > 0 ? opts.scale : null
		const pad = tol + edge
		const cands = this.#tree.search({ minX: wx - pad, minY: wy - pad, maxX: wx + pad, maxY: wy + pad })
		if (cands.length === 0) {
			return null
		}
		// (job 626) below the card step a period's bracket is drawn in its row under the years, outside its box
		if ((scale ?? 1) < CARD_STEP) {
			for (const e of [...cands]) {
				if (isChrono(this.#items.get(e.id))) for (const c of this.#kids.get(e.id) ?? []) cands.push(this.#entries.get(c))
			}
		}
		cands.sort((a, b) => this.compareOrder(b.id, a.id))
		for (const e of cands) {
			// job 275: a covered note (private writing) is never picked: clicks pass through it
			if (isCovered(this.get(e.id))) continue
			const ok = accept === null || accept(e.id)
			if (ok && this.#hitItem(e.id, wx, wy, tol, edge, hollow, textRect, tabWidth, scale)) {
				// (job 616) a dependency of a project plan yields to a milestone of that plan hit there too:
				// the line starts under the diamond at the end of its bar, and a finger's tolerance took it
				const id = this.#milestoneUnder(e.id, cands, wx, wy, tol, accept) ?? e.id
				// (job 626) of brackets one under the other the one at the point, not a neighbour within the tolerance
				if (tol > 0 && this.#items.get(id).data.kind === 'chPeriod') {
					const at = this.hitTest(wx, wy, 0, opts)
					if (this.#items.get(at)?.data.kind === 'chPeriod') return at
				}
				return id
			}
			// (job 658) what lies below the inside of a frame is covered by its fill: a frame lies above
			// older frames with their content, and everything inside it lies above it (came before)
			if (this.#covers(e.id, wx, wy)) return null
		}
		return null
	}

	/**
	 * (Job 658) Whether a frame's filled inside holds a world point (no tolerance): everything
	 * below the frame in the stacking order is hidden there.
	 *
	 * @param {string} id item id
	 * @param {number} wx world x
	 * @param {number} wy world y
	 * @return {boolean}
	 */
	#covers(id, wx, wy) {
		if (!typeInfo(this.#items.get(id)?.t).container) return false
		const a = this.#abs.get(id)
		if (!a) return false
		const [lx, ly] = toLocal(wx, wy, a.x, a.y, a.w, a.h, a.r)
		return lx >= 0 && ly >= 0 && lx <= a.w && ly <= a.h
	}

	/**
	 * (Job 658) Whether a world point of an item is hidden: a frame that lies above it in the
	 * stacking order, and is neither its ancestor nor inside it, holds the point (no tolerance).
	 * For the parts drawn outside the sorted layer (labels' blocks aside: hints, controls,
	 * badges, reaction rows, lock symbols) and the anchors a connector snaps to.
	 *
	 * @param {string} id item id
	 * @param {number} wx world x
	 * @param {number} wy world y
	 * @return {boolean}
	 */
	hiddenAt(id, wx, wy) {
		// only frames cover (#covers); an ancestor lies below id, so compareOrder skips it; one
		// inside id lies above, so skip it here
		return this.#tree.search({ minX: wx, minY: wy, maxX: wx, maxY: wy }).some((e) => this.#covers(e.id, wx, wy)
			&& !this.#containerChain(e.id).includes(id) && this.compareOrder(e.id, id) > 0)
	}

	/**
	 * @param {string} id item id
	 * @return {string|null} (job 658, job 662) its block: itself when it is a frame, else the
	 *   innermost frame it lies in, null for a loose item of the top level. compareOrder keeps a
	 *   frame with everything inside it together, so the items of one block follow each other in
	 *   the order (the loose items of a frame come after its inner frames, as a run of their own)
	 */
	blockOf(id) {
		if (typeInfo(this.#items.get(id)?.t).container) return id
		const c = this.#containerChain(id)
		return c.length > 1 ? c[c.length - 2] : null
	}

	/**
	 * (Job 616) The milestone a dependency yields to at a point.
	 *
	 * @param {string} id the topmost hit
	 * @param {IndexEntry[]} cands the candidates at the point, topmost first
	 * @param {number} wx world x
	 * @param {number} wy world y
	 * @param {number} tol tolerance in world units
	 * @param {((id:string) => boolean)|null} accept hitTest's option
	 * @return {string|null} when id is a dependency of a project plan (a connector that starts at a bar or
	 *   milestone of it): the topmost accepted milestone of that plan whose diamond the point hits (not the label box
	 *   #hitItem counts too: the dependency runs through it and stays to be hit there); else null
	 */
	#milestoneUnder(id, cands, wx, wy, tol, accept) {
		// a connector's plan is that of the bar or milestone it starts at (planView.js planOf)
		const plan = this.#items.get(id).t === 'connector' ? planOf(this, id) : null
		if (plan === null) return null
		for (const c of cands) {
			const m = this.#items.get(c.id)
			if (m.data?.kind !== 'tlMilestone' || m.parent !== plan || (accept && !accept(c.id))) continue
			const a = this.#abs.get(c.id)
			const [lx, ly] = toLocal(wx, wy, a.x, a.y, a.w, a.h, a.r)
			if (hitShape(m.data.kind, lx, ly, a.w, a.h, tol + halfStroke(m))) return c.id
		}
		return null
	}

	/**
	 * Items for a marquee selection (connectors with their route box).
	 *
	 * @param {{x:number, y:number, w:number, h:number}} rect world rectangle (w/h may be negative)
	 * @param {'intersect'|'contain'} [mode] 'contain' = box completely inside
	 * @return {string[]} ids in stacking order (bottom first)
	 */
	queryRect(rect, mode = 'intersect') {
		const r = normRect(rect)
		const out = []
		for (const e of this.#tree.search(r)) {
			const b = this.#boxOf(e.id)
			// job 275: nor caught by a marquee or a new frame
			if (!b || isCovered(this.get(e.id))) continue
			const hit = mode === 'contain'
				? b[0] >= r.minX && b[1] >= r.minY && b[2] <= r.maxX && b[3] <= r.maxY
				: b[0] <= r.maxX && b[2] >= r.minX && b[1] <= r.maxY && b[3] >= r.minY
			if (hit) out.push(e.id)
		}
		return this.sortByOrder(out)
	}

	/**
	 * Topmost container whose box contains a world point (drop target, parent of a new item).
	 *
	 * @param {number} wx world x
	 * @param {number} wy world y
	 * @param {Iterable<string>} [excludeIds] containers to skip (dragged items and their descendants)
	 * @return {string|null}
	 */
	topContainerAt(wx, wy, excludeIds = new Set()) {
		const exclude = excludeIds instanceof Set ? excludeIds : new Set(excludeIds)
		let best = null
		for (const e of this.#tree.search({ minX: wx, minY: wy, maxX: wx, maxY: wy })) {
			if (exclude.has(e.id)) continue
			const it = this.#items.get(e.id)
			if (!typeInfo(it.t).container) continue
			const a = this.#abs.get(e.id)
			const [lx, ly] = toLocal(wx, wy, a.x, a.y, a.w, a.h, a.r)
			if (lx < 0 || ly < 0 || lx > a.w || ly > a.h) continue
			if (best === null || this.compareOrder(e.id, best) > 0) {
				best = e.id
			}
		}
		return best
	}

	/**
	 * @param {string} id item id
	 * @return {string[]} items whose parent field names id (in stacking order)
	 */
	childrenOf(id) {
		const kids = this.#kids.get(id)
		if (!kids) {
			return []
		}
		return this.sortByOrder([...kids].filter((k) => this.#items.has(k)))
	}

	/**
	 * Group index (M2, SPEC-M1 §1.2 "(R20) Gruppieren"): the items whose
	 * `group` is groupId, a group of one included (model/groups.js decides
	 * what counts as a group).
	 *
	 * @param {string} groupId group id
	 * @return {string[]} its items in stacking order (compareOrder), [] for an unknown id
	 */
	membersOf(groupId) {
		const set = typeof groupId === 'string' ? this.#groups.get(groupId) : undefined
		return set ? this.sortByOrder(set) : []
	}

	/**
	 * @param {string} groupId group id
	 * @return {number} how many items have this group, without sorting (O(1);
	 *   model/groups.js groupOf asks it for every id)
	 */
	groupSize(groupId) {
		return typeof groupId === 'string' ? this.#groups.get(groupId)?.size ?? 0 : 0
	}

	/**
	 * @param {string} id item id
	 * @return {string[]} all items below id in the parent tree (breadth first, without id)
	 */
	descendantsOf(id) {
		const out = []
		const seen = new Set([id])
		let level = [id]
		for (let depth = 0; depth < MAX_DEPTH && level.length > 0; depth++) {
			const next = []
			for (const p of level) {
				const kids = this.#kids.get(p)
				if (!kids) continue
				for (const k of kids) {
					if (seen.has(k) || !this.#items.has(k)) continue
					seen.add(k)
					out.push(k)
					next.push(k)
				}
			}
			level = next
		}
		return out
	}

	/**
	 * Total stacking order (job 658: tree order). An ancestor lies below
	 * everything inside it; otherwise the two items compare by their first
	 * differing container ancestors (outermost first, then the item itself),
	 * which are siblings: layer rank (frames behind content), z key (code
	 * units), id as the tie breaker. So a frame lies above an older frame
	 * together with everything inside it, and loose content of the same
	 * parent lies above both. Unknown ids compare as content without a key.
	 *
	 * @param {string} a item id
	 * @param {string} b item id
	 * @return {number} < 0 when a lies below b
	 */
	compareOrder(a, b) {
		// one sort per change of the order, then two lookups per comparison
		const qa = this.#rankMap().get(a)
		const qb = this.#ranks.get(b)
		return qa !== undefined && qb !== undefined ? qa - qb : this.#compareTree(a, b)
	}

	/**
	 * @return {Map<string, number>} (job 658) every item's place in the stacking order, sorted again after a change of it
	 */
	#rankMap() {
		if (this.#ranks === null) {
			this.#ranks = new Map([...this.#items.keys()].sort((a, b) => this.#compareTree(a, b)).map((id, i) => [id, i]))
		}
		return this.#ranks
	}

	/**
	 * @param {string} a item id
	 * @param {string} b item id
	 * @return {number} (job 658) the tree order of compareOrder, computed
	 */
	#compareTree(a, b) {
		if (a === b) {
			return 0
		}
		const ia = this.#items.get(a)
		const ib = this.#items.get(b)
		if (ia && ib && (ia.parent ?? null) !== (ib.parent ?? null)) {
			const ca = this.#containerChain(a)
			const cb = this.#containerChain(b)
			let i = 0
			while (i < ca.length && i < cb.length && ca[i] === cb[i]) i++
			if (i === ca.length) return -1
			if (i === cb.length) return 1
			return this.#compareSiblings(ca[i], cb[i])
		}
		return this.#compareSiblings(a, b)
	}

	/**
	 * @param {string} a item id
	 * @param {string} b item id
	 * @return {number} the order of two items of one parent: layer rank, then z key and id
	 */
	#compareSiblings(a, b) {
		const ia = this.#items.get(a)
		const ib = this.#items.get(b)
		const ra = ia ? layerRank(ia.t) : 1
		const rb = ib ? layerRank(ib.t) : 1
		if (ra !== rb) {
			return ra < rb ? -1 : 1
		}
		return this.#compareFlat(a, b)
	}

	/**
	 * @param {string} a item id
	 * @param {string} b item id
	 * @return {number} the order by z key and id alone
	 */
	#compareFlat(a, b) {
		const ia = this.#items.get(a)
		const ib = this.#items.get(b)
		const za = ia && typeof ia.z === 'string' ? ia.z : ''
		const zb = ib && typeof ib.z === 'string' ? ib.z : ''
		// (job 615) a milestone below the top bar of its plan counts directly above that bar
		const la = this.#liftOf(a, ia, za)
		const lb = this.#liftOf(b, ib, zb)
		if (la !== null || lb !== null) {
			const ka = la ?? { z: za, id: a }
			const kb = lb ?? { z: zb, id: b }
			if (ka.z !== kb.z) return ka.z < kb.z ? -1 : 1
			if (ka.id !== kb.id) return ka.id < kb.id ? -1 : 1
			// the same slot: the bar itself below the milestones lifted onto it, those by their own (z, id)
			if ((la !== null) !== (lb !== null)) return la !== null ? 1 : -1
		}
		if (za !== zb) {
			return za < zb ? -1 : 1
		}
		return a < b ? -1 : 1
	}

	/**
	 * (Job 615) A milestone always draws above the bars of its plan: when it
	 * lies below the plan's top bar by (z, id), that bar's key is its place.
	 *
	 * @param {string} id item id
	 * @param {object|undefined} it its item
	 * @param {string} z its own key ('' for none)
	 * @return {{z:string, id:string}|null} the top bar it is lifted onto, null for no lift
	 */
	#liftOf(id, it, z) {
		if (!it || it.t !== 'shape' || it.data?.kind !== 'tlMilestone' || typeof it.parent !== 'string') return null
		let top = this.#topBar.get(it.parent)
		if (top === undefined) {
			top = null
			if (isTimeline(this.#items.get(it.parent))) {
				for (const k of this.#kids.get(it.parent) ?? []) {
					const c = this.#items.get(k)
					if (!c || c.t !== 'shape' || c.data?.kind !== 'tlBar') continue
					const cz = typeof c.z === 'string' ? c.z : ''
					if (top === null || cz > top.z || (cz === top.z && k > top.id)) top = { z: cz, id: k }
				}
			}
			this.#topBar.set(it.parent, top)
		}
		if (top === null) return null
		return z < top.z || (z === top.z && id < top.id) ? top : null
	}

	/**
	 * (Job 290) The container ancestors of id that the model holds, outermost
	 * first, then id itself; at most MAX_DEPTH of them, a cycle ends the chain
	 * (like #computeAbs).
	 *
	 * @param {string} id item id
	 * @return {string[]}
	 */
	#containerChain(id) {
		const hit = this.#chains.get(id)
		if (hit !== undefined) return hit
		const out = [id]
		const seen = new Set(out)
		let p = this.#items.get(id)?.parent ?? null
		for (let depth = 0; depth < MAX_DEPTH && p !== null; depth++) {
			const it = this.#items.get(p)
			if (!it || !typeInfo(it.t).container || seen.has(p)) break
			seen.add(p)
			out.push(p)
			p = it.parent ?? null
		}
		out.reverse()
		this.#chains.set(id, out)
		return out
	}

	/**
	 * @param {Iterable<string>} ids item ids
	 * @return {string[]} new array, bottom first
	 */
	sortByOrder(ids) {
		// (job 658) compareOrder looks up the ranks of the cached order
		return [...ids].sort((a, b) => this.compareOrder(a, b))
	}

	/**
	 * @param {'back'|'content'} layer registry layer
	 * @return {string|null} highest valid z key on that layer (invalid stored keys are skipped)
	 */
	maxZ(layer) {
		return this.#extremeZ(layer, 1)
	}

	/**
	 * @param {'back'|'content'} layer registry layer
	 * @return {string|null} lowest valid z key on that layer (invalid stored keys are skipped)
	 */
	minZ(layer) {
		return this.#extremeZ(layer, -1)
	}

	/**
	 * @param {Iterable<string>} ids item ids (unknown ids and connectors without a route are skipped)
	 * @return {{x:number, y:number, w:number, h:number}|null} union of the (rotated)
	 *   absolute boxes; connectors count with their route box
	 */
	boundsOf(ids) {
		let minX = Infinity
		let minY = Infinity
		let maxX = -Infinity
		let maxY = -Infinity
		for (const id of ids) {
			const b = this.#boxOf(id)
			if (!b) continue
			minX = Math.min(minX, b[0])
			minY = Math.min(minY, b[1])
			maxX = Math.max(maxX, b[2])
			maxY = Math.max(maxY, b[3])
		}
		if (minX === Infinity) {
			return null
		}
		return { x: minX, y: minY, w: maxX - minX, h: maxY - minY }
	}

	/** @return {{x:number, y:number, w:number, h:number}|null} bounds of all items, null for an empty board */
	allBounds() {
		return this.boundsOf(this.#items.keys())
	}

	// ---------------------------------------------------------------- internals

	/**
	 * @param {string} id item id
	 * @return {number[]|null} [minX, minY, maxX, maxY]: the (rotated) absolute
	 *   box, for a connector its route box; null when unknown or unrouted
	 */
	#boxOf(id) {
		const it = this.#items.get(id)
		if (!it) return null
		if (isRouted(it.t)) {
			const r = this.#conn.get(id)
			return r ? r.geom.bbox : null
		}
		const a = this.#abs.get(id)
		const b = rotatedBBox(a.x, a.y, a.w, a.h, a.r)
		return [Math.min(b[0], b[2]), Math.min(b[1], b[3]), Math.max(b[0], b[2]), Math.max(b[1], b[3])]
	}

	/**
	 * @param {'back'|'content'} layer registry layer
	 * @param {1|-1} sign 1 = maximum, -1 = minimum
	 * @return {string|null}
	 */
	#extremeZ(layer, sign) {
		let best = null
		for (const it of this.#items.values()) {
			if (typeInfo(it.t).layer !== layer || !isValidKey(it.z)) continue
			if (best === null || (sign > 0 ? it.z > best : it.z < best)) {
				best = it.z
			}
		}
		return best
	}

	/**
	 * @param {string|null} parent declared parent
	 * @param {string} id child
	 */
	#linkKid(parent, id) {
		if (parent === null) return
		let set = this.#kids.get(parent)
		if (!set) {
			set = new Set()
			this.#kids.set(parent, set)
		}
		set.add(id)
	}

	/**
	 * @param {string|null} parent declared parent
	 * @param {string} id child
	 */
	#unlinkKid(parent, id) {
		if (parent === null) return
		const set = this.#kids.get(parent)
		if (!set) return
		set.delete(id)
		if (set.size === 0) this.#kids.delete(parent)
	}

	/**
	 * @param {string|null} group the item's group
	 * @param {string} id item
	 */
	#linkGroup(group, id) {
		if (typeof group !== 'string') return
		let set = this.#groups.get(group)
		if (!set) {
			set = new Set()
			this.#groups.set(group, set)
		}
		set.add(id)
	}

	/**
	 * @param {string|null} group the item's former group
	 * @param {string} id item
	 */
	#unlinkGroup(group, id) {
		if (typeof group !== 'string') return
		const set = this.#groups.get(group)
		if (!set) return
		set.delete(id)
		if (set.size === 0) this.#groups.delete(group)
	}

	/**
	 * @param {WireItem} it item
	 * @return {string[]} items its stored ends name (connectors only)
	 */
	#boundItems(it) {
		if (!isRouted(it.t)) return []
		const out = []
		for (const which of ENDS) {
			// the stored end through its registry rule (Rev 8): an invalid end binds nothing
			const item = fieldValue(it, 'data.' + which)?.item
			if (typeof item === 'string' && !out.includes(item)) out.push(item)
		}
		return out
	}

	/**
	 * @param {string} id connector id
	 * @param {WireItem} it its state
	 */
	#linkEnds(id, it) {
		for (const target of this.#boundItems(it)) {
			let set = this.#links.get(target)
			if (!set) {
				set = new Set()
				this.#links.set(target, set)
			}
			set.add(id)
		}
	}

	/**
	 * @param {string} id connector id
	 * @param {WireItem} it its previous state
	 */
	#unlinkEnds(id, it) {
		for (const target of this.#boundItems(it)) {
			const set = this.#links.get(target)
			if (!set) continue
			set.delete(id)
			if (set.size === 0) this.#links.delete(target)
		}
	}

	/** @param {string} id connector that is gone or no connector any more */
	#dropConnState(id) {
		this.#dropWatch(id)
		this.#beside.delete(id)
		this.#conn.delete(id)
		this.#last.delete(id)
		this.#shift.delete(id)
		this.#localEnds.delete(id)
	}

	/**
	 * Absolute box through the parent chain: only existing containers count,
	 * at most MAX_DEPTH levels, a cycle puts the item at the root.
	 *
	 * @param {string} id item id
	 * @return {AbsBox}
	 */
	#computeAbs(id) {
		const it = this.#items.get(id)
		let x = it.x
		let y = it.y
		let cur = it
		const seen = new Set([id])
		for (let depth = 0; depth < MAX_DEPTH; depth++) {
			const pid = cur.parent
			if (pid === null) break
			const p = this.#items.get(pid)
			if (!p || !typeInfo(p.t).container) break
			if (seen.has(pid)) {
				x = it.x
				y = it.y
				break
			}
			seen.add(pid)
			x += p.x
			y += p.y
			cur = p
		}
		return { x, y, w: it.w, h: it.h, r: it.r }
	}

	/**
	 * Recomputes abs + index for the dirty items and all their descendants,
	 * then routes the connectors that are dirty themselves or attached to
	 * anything whose box changed, appeared or vanished.
	 *
	 * @param {Set<string>} dirty changed items
	 * @param {Set<string>} added items new in this change (not reported in geometry)
	 * @param {Set<string>} geometry collects ids whose box or route changed
	 * @param {Set<string>} [gone] items removed in this change (their connectors route anew)
	 * @param {IndexEntry[]} [goneEntries] (job 197) the index entries of the removed items
	 * @param {Set<string|null>} [plans] (job 591) containers the change happened in (besides the dirty items' own)
	 */
	#recompute(dirty, added, geometry, gone = new Set(), goneEntries = [], plans = new Set()) {
		this.#planViews.clear()
		const all = new Set()
		for (const id of dirty) {
			if (all.has(id)) continue
			all.add(id)
			for (const d of this.descendantsOf(id)) all.add(d)
		}
		const moved = new Set(gone)
		const routed = new Set()
		// (job 197) index entries of obstacles before and after this change
		const shifted = [...goneEntries]
		for (const id of all) {
			const it = this.#items.get(id)
			if (!it) continue
			const before = this.#abs.get(id)
			const a = this.#computeAbs(id)
			this.#abs.set(id, a)
			const old = this.#entries.get(id)
			if (isRouted(it.t)) {
				if (old && !isRouted(old.t)) shifted.push(old)
				routed.add(id)
				continue
			}
			this.#reindex(id, a)
			const now = this.#entries.get(id)
			if (!old || old.t !== now.t || old.minX !== now.minX || old.minY !== now.minY || old.maxX !== now.maxX || old.maxY !== now.maxY) {
				if (old) shifted.push(old)
				shifted.push(now)
			}
			if (added.has(id) || !before || !sameBox(before, a)) moved.add(id)
			if (!added.has(id) && before && !sameBox(before, a)) {
				geometry.add(id)
			}
		}
		if (moved.size > 0) {
			for (const id of moved) {
				const set = this.#links.get(id)
				if (!set) continue
				for (const c of set) {
					if (this.#items.has(c)) routed.add(c)
				}
			}
		}
		for (const e of shifted) {
			if (!isObstacle(e.t)) continue
			for (const w of this.#watch.search(e)) {
				if (this.#items.has(w.id)) routed.add(w.id)
			}
		}
		// (job 591) the dependencies of the plans changed in, whose bar's text beside it stands elsewhere now
		for (const id of all) plans.add(id).add(this.#items.get(id)?.parent ?? null)
		for (const p of plans) {
			if (!isTimeline(this.#items.get(p))) continue
			for (const k of this.#kids.get(p) ?? []) {
				for (const c of this.#links.get(k) ?? []) {
					const it = this.#items.get(c)
					if (!it || routed.has(c)) continue
					const now = this.#labelKey(this.#besideOf(c, it), this.#conn.get(c)?.geom?.reach)
					if (now !== (this.#beside.get(c) ?? '')) routed.add(c)
				}
			}
		}
		for (const id of routed) {
			const before = this.#conn.get(id) ?? null
			const route = this.#route(id)
			if (route) this.#conn.set(id, route)
			else this.#conn.delete(id)
			this.#reindexConn(id, route)
			if (!added.has(id) && !sameRoute(before, route)) geometry.add(id)
		}
	}

	/**
	 * The route of a connector from its ends (local override, else stored;
	 * free ends with the local shift) and the boxes of its targets (preview
	 * box of the resolver, else the absolute box; a missing target: the last
	 * docked point of that end).
	 *
	 * @param {string} id connector id
	 * @return {Route|null} null when an end is invalid or has never docked
	 */
	#route(id) {
		const it = this.#items.get(id)
		const local = this.#localEnds.get(id)
		const shift = this.#shift.get(id)
		const last = this.#last.get(id)
		const ends = []
		const targets = []
		for (const which of ENDS) {
			const own = local && hasOwn(local, which)
			let ep = own ? local[which] : (fieldValue(it, 'data.' + which) ?? null)
			if (ep === null) return null
			if (hasOwn(ep, 'item')) {
				const box = this.#targetBox(ep.item)
				ends.push({ box, ep, point: box ? null : (last?.[which] ?? null) })
				targets.push(ep.item)
				continue
			}
			if (shift && !own) ep = { x: ep.x + shift.dx, y: ep.y + shift.dy }
			ends.push({ box: null, ep, point: null })
		}
		const route = fieldValue(it, 'data.route')
		// (job 591) a dependency keeps out of the text beside the bar it leaves, (job 619) and of every label of its plan
		const texts = this.#besideOf(id, it)
		const geom = routeConnector(ends[0], ends[1], route, route === 'elbow' ? { obstacles: this.obstaclesFor(targets), ...(texts ?? {}) } : {})
		const key = geom ? this.#labelKey(texts, geom.reach) : ''
		if (key !== '') this.#beside.set(id, key)
		else this.#beside.delete(id)
		if (!geom) return null
		this.#last.set(id, { start: { x: geom.start.x, y: geom.start.y }, end: { x: geom.end.x, y: geom.end.y } })
		return { geom, label: labelBox(fieldValue(it, 'data.label'), geom.labelAt) }
	}

	/**
	 * (Job 619) What a dependency's route was made with: the texts beside its bars and the labels its reach touches.
	 *
	 * @param {{beside: (number[]|null), besideEnd: (number[]|null), labels: number[][]}|null} texts #besideOf
	 * @param {number[]|undefined} reach the route's reach (connectors.js); without one every label counts
	 * @return {string} '' for none
	 */
	#labelKey(texts, reach) {
		if (!texts) return ''
		const near = Array.isArray(reach)
			? texts.labels.filter((r) => r[0] <= reach[2] && r[2] >= reach[0] && r[1] <= reach[3] && r[3] >= reach[1])
			: texts.labels
		return (texts.beside ?? []).join() + '|' + (texts.besideEnd ?? []).join() + '|' + near.map((r) => r.join()).sort().join(';')
	}

	/**
	 * (Job 591) The text beside the bar a dependency leaves (planView.js `beside`), (job 619) the text beside
	 * the bar it enters and every label of its plan.
	 *
	 * @param {string} id connector id
	 * @param {object} it its item (a connector)
	 * @return {{beside: (number[]|null), besideEnd: (number[]|null), labels: number[][]}|null} the boxes to keep
	 *   out of; null for any other connector, a route that is no elbow, an end held locally (retarget preview)
	 *   and a bar shown elsewhere than its box (remote drag preview)
	 */
	#besideOf(id, it) {
		const from = it.data?.start?.item
		if (it.data?.route !== 'elbow' || this.#localEnds.has(id)) return null
		const plan = this.#items.get(from)?.parent
		if (!isTimeline(this.#items.get(plan))) return null
		const a = this.#abs.get(from)
		const b = this.#targetBox(from)
		if (!a || !b || !sameBox(a, b)) return null
		let views = this.#planViews.get(plan)
		if (views === undefined) {
			views = planViews(this, plan, { uncut: this.uncut })
			this.#planViews.set(plan, views)
		}
		if (!views?.deps?.has(id)) return null
		// the bar it enters, shown elsewhere than its box: its own text does not count
		const to = it.data?.end?.item
		const ea = this.#abs.get(to)
		const eb = this.#targetBox(to)
		const there = ea && eb && sameBox(ea, eb)
		return { beside: views.beside.get(id) ?? null, besideEnd: there ? (views.besideEnd.get(id) ?? null) : null, labels: views.labels.map((l) => l.rect) }
	}

	/**
	 * @param {string} target item a connector end names
	 * @return {AbsBox|null} its preview box (resolver) or absolute box; null when unknown
	 */
	#targetBox(target) {
		const t = this.#items.get(target)
		if (!t || isRouted(t.t)) return null
		if (this.#boxResolver !== null) {
			const b = this.#boxResolver(target)
			if (isMap(b) && [b.x, b.y, b.w, b.h].every(Number.isFinite)) {
				return { x: b.x, y: b.y, w: b.w, h: b.h, r: Number.isFinite(b.r) ? b.r : 0 }
			}
		}
		return this.#abs.get(target) ?? null
	}

	/** @param {string} id connector whose watch rectangle goes (job 197) */
	#dropWatch(id) {
		const w = this.#watchEntries.get(id)
		if (!w) return
		this.#watch.remove(w)
		this.#watchEntries.delete(id)
	}

	/**
	 * @param {string} id connector id
	 * @param {Route|null} route its route
	 */
	#reindexConn(id, route) {
		const old = this.#entries.get(id)
		if (old) {
			this.#tree.remove(old)
			this.#entries.delete(id)
		}
		this.#dropWatch(id)
		const w = route ? watchEntry(id, route) : null
		if (w) {
			this.#watchEntries.set(id, w)
			this.#watch.insert(w)
		}
		if (!route) return
		const e = this.#connEntry(id, route)
		this.#entries.set(id, e)
		this.#tree.insert(e)
	}

	/**
	 * rbush entry of a connector ('line'): route box padded with cap size +
	 * strokeWidth/2, joined with the label box.
	 *
	 * @param {string} id connector id
	 * @param {Route} route its route
	 * @return {IndexEntry}
	 */
	#connEntry(id, route) {
		const it = this.#items.get(id)
		const sw = fieldValue(it, 'style.strokeWidth')
		const d = capSize(sw) + (typeof sw === 'number' && sw > 0 ? sw / 2 : 0)
		const [x0, y0, x1, y1] = route.geom.bbox
		let minX = x0 - d
		let minY = y0 - d
		let maxX = x1 + d
		let maxY = y1 + d
		const l = route.label
		if (l) {
			minX = Math.min(minX, l.x)
			minY = Math.min(minY, l.y)
			maxX = Math.max(maxX, l.x + l.w)
			maxY = Math.max(maxY, l.y + l.h)
		}
		return { minX, minY, maxX, maxY, id, t: it.t }
	}

	/**
	 * @param {string} id item id
	 * @param {AbsBox} a absolute box
	 * @return {IndexEntry}
	 */
	#makeEntry(id, a) {
		const it = this.#items.get(id)
		const pad = typeInfo(it.t).pad
		// (job 188) a note pad with its sheets (never rotated: rotatable false); job 263: plus the shadow below
		const e = pad === 'band' ? padExtent(a.w, a.h) : a
		const b = rotatedBBox(a.x, a.y, e.w, e.h, pad === 'band' ? 0 : a.r)
		let minX = Math.min(b[0], b[2])
		let minY = Math.min(b[1], b[3])
		let maxX = Math.max(b[0], b[2])
		let maxY = Math.max(b[1], b[3])
		if (pad === 'title') {
			minX -= FRAME_PAD
			maxX += FRAME_PAD
			maxY += FRAME_PAD
			minY -= Math.max(FRAME_TITLE_PAD, FRAME_TITLE_BAND)
		} else {
			// (job 263) a note pad's bottom sheet casts the note shadow too
			const d = pad === 'shadow' || pad === 'band' ? STICKY_PAD : pad === 'stroke' ? halfStroke(it) : 0
			minX -= d
			minY -= d
			maxX += d
			maxY += d
		}
		// (job 211) the label below a symbol, BPMN event or gateway, turned with the box around its centre
		const l = shapeLabelOf(it, a)
		if (l) {
			const r = (a.r || 0) * Math.PI / 180
			const cos = Math.cos(r)
			const sin = Math.sin(r)
			const cx = a.x + a.w / 2
			const cy = a.y + a.h / 2
			for (const [lx, ly] of [[l.x, l.y], [l.x + l.w, l.y], [l.x, l.y + l.h], [l.x + l.w, l.y + l.h]]) {
				const dx = lx - a.w / 2
				const dy = ly - a.h / 2
				const wx = cx + dx * cos - dy * sin
				const wy = cy + dx * sin + dy * cos
				minX = Math.min(minX, wx)
				minY = Math.min(minY, wy)
				maxX = Math.max(maxX, wx)
				maxY = Math.max(maxY, wy)
			}
		}
		return { minX, minY, maxX, maxY, id, t: it.t }
	}

	/**
	 * @param {string} id item id
	 * @param {AbsBox} a new absolute box
	 */
	#reindex(id, a) {
		const old = this.#entries.get(id)
		if (old) {
			this.#tree.remove(old)
		}
		const e = this.#makeEntry(id, a)
		this.#entries.set(id, e)
		this.#tree.insert(e)
	}

	/**
	 * @param {string} id item id
	 * @param {number} wx world x
	 * @param {number} wy world y
	 * @param {number} tol tolerance (world)
	 * @param {number} edge frame border band (world)
	 * @param {boolean} hollow (job 170) a shape without fill hits only in its border band
	 * @param {((id:string) => object|null)|null} textRect (job 177) and in the text zone of this text block
	 * @param {((id:string) => number|null)|null} tabWidth (job 252) above a frame only its tab this wide
	 *   hits; null: the whole title band
	 * @return {boolean}
	 */
	/**
	 * (Job 528) The hit of an event of a chronology: its card (chronoView.js
	 * eventGeometry) and a circle of EVENT_POINT_HIT around its point on the
	 * line. Its box also holds the stem, which on an outer floor reaches over the
	 * cards of the inner floors: there the click goes on to them.
	 *
	 * @param {object} it the event
	 * @param {number} lx x in its box
	 * @param {number} ly y in its box
	 * @param {number} tol tolerance (world)
	 * @return {boolean|null} null: no chronology around it (the box counts)
	 */
	#chronoEventHit(it, lx, ly, tol, scale = null) {
		const f = typeof it.parent === 'string' ? this.#items.get(it.parent) : null
		const fa = f ? this.#abs.get(f.id) : null
		if (!fa || !isChrono(f)) return null
		// (job 577) the line and its dense spots once per change of the model, not per event under the pointer
		const today = localToday()
		let k = this.#chronoHit.get(f.id)
		if (!k || k.today !== today) {
			// (job 549) the line with its magnifiers
			k = { today, line: chronoLine(this, f.id), dense: null }
			this.#chronoHit.set(f.id, k)
		}
		// (job 547) a card in a dense spot is a compact card
		let dense = false
		if (eventSize(it.data).kind === 'card') {
			k.dense ??= denseEvents(this, f.id, today)
			dense = k.dense.has(it.id)
		}
		const { card, point } = eventGeometry(k.line, fa.w, it, today, dense)
		// (job 551) below the card step the card is hidden: only its anchor on the line (the label: the scene's
		// chronoLabelAt); in the overview nothing of the event is drawn, nothing hits
		if (scale !== null && scale < LABEL_STEP) return false
		if (scale !== null && scale < CARD_STEP) return Math.hypot(lx - point.x, ly - point.y) <= ANCHOR_HIT_PX / scale + tol
		if (inRect(lx, ly, card, tol)) return true
		return Math.hypot(lx - point.x, ly - point.y) <= EVENT_POINT_HIT + tol
	}

	#hitItem(id, wx, wy, tol, edge, hollow, textRect, tabWidth, scale = null) {
		const it = this.#items.get(id)
		const mode = typeInfo(it.t).hit
		if (mode === 'line') {
			return this.#hitLine(id, it, wx, wy, tol)
		}
		const a = this.#abs.get(id)
		const [lx, ly] = toLocal(wx, wy, a.x, a.y, a.w, a.h, a.r)
		if (mode === 'shape') {
			const kind = fieldValue(it, 'data.kind')
			// (job 528) an event of a chronology: its card and its point, not the stem between them
			if (kind === 'chEvent') {
				const ev = this.#chronoEventHit(it, lx, ly, tol, scale)
				if (ev !== null) return ev
			}
			// (job 626) below the card step the bracket of a period where it is drawn
			const b = kind === 'chPeriod' && this.drawnBox(id, scale)
			if (b && b !== a) return inRect(wx, wy, b, tol)
			const half = halfStroke(it)
			// (job 211) the label below a symbol, BPMN event or gateway, filled or not
			if (inRect(lx, ly, shapeLabelOf(it, a), tol)) return true
			if (!hitShape(kind, lx, ly, a.w, a.h, tol + half)) return false
			// (job 170) the empty inside of a shape without fill is canvas, like a frame's
			if (!hollow || !isUnfilledShape(it) || !inHollow(kind, lx, ly, a.w, a.h, edge + tol + half)) return true
			// (job 177) except its text zone, like a frame's title
			return textRect !== null && inRect(lx, ly, textRect(id), tol)
		}
		if (mode === 'pad') {
			// (job 188) the box and the sheets of a note pad (job 263: the binding lies on the box)
			return padPartAt(lx, ly, a.w, a.h, tol) !== null
		}
		if (mode === 'ink') {
			// (job 273) only the line of a pen stroke; the rest of its box is empty canvas
			return distToStroke(pointsOf(it.data?.points), lx, ly) <= tol + fieldValue(it, 'style.strokeWidth') / 2
		}
		if (mode === 'tree') {
			// (job 195) only the nodes and fold dots of a mind map; the rest of its box is empty canvas
			return nodeAtLayout(this.treeLayoutOf(id), lx, ly, tol) !== null
		}
		if (mode === 'frameEdge') {
			if (ly >= -FRAME_TITLE_BAND - tol && ly < 0 && lx >= -tol) {
				// (job 252) with tabWidth only the visible tab hits (none: nothing above the frame)
				const tw = tabWidth === null ? a.w : tabWidth(id)
				if (typeof tw === 'number' && Number.isFinite(tw) && tw > 0 && lx <= Math.min(tw, a.w) + tol) {
					return true
				}
			}
			// (job 199) the head column of a frame with lanes (job 208: none for a single lane without a name)
			const hw = laneHeadW(it, a.w)
			if (hasLanes(it) && hw > 0 && lx >= -tol && lx <= hw + tol && ly >= 0 && ly <= a.h + tol) {
				return true
			}
			// (job 208) and the head row of its columns
			const top = colTop(it, a.h)
			if (top > 0 && lx >= -tol && lx <= a.w + tol && ly >= 0 && ly <= top + tol) {
				return true
			}
			const d = edge + tol
			const inOuter = lx >= -d && ly >= -d && lx <= a.w + d && ly <= a.h + d
			const inInner = lx > d && ly > d && lx < a.w - d && ly < a.h - d
			return inOuter && !inInner
		}
		return lx >= -tol && ly >= -tol && lx <= a.w + tol && ly <= a.h + tol
	}

	/**
	 * Hit mode 'line': the route within tol + strokeWidth/2, a cap within
	 * tol + capSize/2 of its end point, or the label box (widened by tol).
	 *
	 * @param {string} id connector id
	 * @param {WireItem} it connector
	 * @param {number} wx world x
	 * @param {number} wy world y
	 * @param {number} tol tolerance (world)
	 * @return {boolean}
	 */
	#hitLine(id, it, wx, wy, tol) {
		const r = this.#conn.get(id)
		if (!r) return false
		const sw = fieldValue(it, 'style.strokeWidth')
		const half = typeof sw === 'number' && sw > 0 ? sw / 2 : 1
		if (distToPolyline(wx, wy, r.geom.hitPts) <= tol + half) return true
		const cap = capSize(sw) / 2 + tol
		for (const which of ENDS) {
			if (fieldValue(it, which === 'start' ? 'style.startCap' : 'style.endCap') === 'none') continue
			const p = r.geom[which]
			if (Math.hypot(wx - p.x, wy - p.y) <= cap) return true
		}
		const l = r.label
		return !!l && wx >= l.x - tol && wx <= l.x + l.w + tol && wy >= l.y - tol && wy <= l.y + l.h + tol
	}
}
